import json
from datetime import datetime, timezone
from decimal import Decimal, ROUND_FLOOR
from zoneinfo import ZoneInfo
from src.parsers.chain_validator import validate_contract
from src.risk.risk_manager import BotState


class PositionMonitor:
    @staticmethod
    async def sync_pending(manager):
        timeout = int(getattr(manager.risk.settings, 'order_timeout_seconds', 300) or 300)
        now = datetime.now(timezone.utc)
        for order_id in list(manager.pending):
            try:
                order_peek = manager.pending.get(order_id)
                is_stop = order_peek is not None and getattr(order_peek.request, 'order_type', 'LIMIT') == 'STOP_LOSS'
                placed = getattr(manager, 'pending_since', {}).get(order_id)
                # Never timeout-cancel resting broker stops — they are protection, not stale limits.
                if placed and not is_stop and (now - placed).total_seconds() >= timeout:
                    try:
                        result = await manager.broker.cancel_order(order_id)
                        await manager._record_fill(result)
                        manager.pending.pop(order_id, None)
                        if hasattr(manager, 'pending_since'):
                            manager.pending_since.pop(order_id, None)
                        await manager.audit('ORDER_TIMEOUT_CANCEL', json.dumps({
                            'id': order_id, 'timeout': timeout,
                            'note': 'Working limit cancelled after order_timeout_seconds',
                        }))
                        continue
                    except Exception:
                        await manager.audit('ORDER_TIMEOUT_CANCEL_FAILED', order_id)
                order = await manager.broker.get_order(order_id)
                await manager._record_fill(order)
                if order.status in ('FILLED', 'CANCELLED', 'REJECTED'):
                    del manager.pending[order_id]
                    if hasattr(manager, 'pending_since'):
                        manager.pending_since.pop(order_id, None)
                    await manager.audit('ORDER_ACK', json.dumps({'id': order.id, 'client_order_id': order.request.client_order_id, 'status': order.status}))
            except Exception:
                if manager.risk.state in (BotState.RUNNING, BotState.PAUSED):
                    manager.risk.state = BotState.RECONCILIATION_REQUIRED
                await manager.audit('MONITOR_FAILED', f'Order status unavailable: {order_id}')

    @staticmethod
    async def sync_native_stops(manager):
        for key, position in list(manager.positions.items()):
            stop_id = getattr(position, 'broker_stop_order_id', None)
            if not stop_id:
                continue
            try:
                order = await manager.broker.get_order(stop_id)
                if order.status == 'FILLED':
                    await manager._record_fill(order)
                    if key in manager.positions:
                        manager.positions[key].broker_stop_order_id = None
                    await manager.audit('NATIVE_STOP_FILLED', json.dumps({'id': stop_id, 'contract': key}))
                    # Drop residual working limits for this contract so a filled stop cannot leave orphans.
                    for pending in [o for o in list(manager.pending.values()) if o.request.contract.key == key]:
                        try:
                            result = await manager.broker.cancel_order(pending.id)
                            await manager._record_fill(result)
                            manager.pending.pop(pending.id, None)
                            if hasattr(manager, 'pending_since'):
                                manager.pending_since.pop(pending.id, None)
                            await manager.audit('ORDER_ACK', json.dumps({
                                'id': result.id, 'client_order_id': result.request.client_order_id, 'status': result.status,
                            }))
                        except Exception:
                            await manager.audit('EXIT_FAILED', f'Cannot clear residual after native stop: {pending.id}')
                elif order.status in ('CANCELLED', 'REJECTED'):
                    position.broker_stop_order_id = None
                    await manager.audit('NATIVE_STOP_GONE', json.dumps({'id': stop_id, 'status': order.status, 'contract': key}))
                    await manager.ensure_native_stop(position, replace=False)
            except Exception:
                await manager.audit('NATIVE_STOP_SYNC_FAILED', f'{key}:{stop_id}')

    @classmethod
    async def maybe_flatten_for_close(cls, manager):
        stamp = (getattr(manager.risk.settings, 'flatten_before_close_et', '') or '').strip()
        if not stamp or not manager.positions:
            return
        try:
            hour, minute = [int(x) for x in stamp.split(':')]
            now_et = datetime.now(ZoneInfo('America/New_York'))
            if (now_et.hour, now_et.minute) < (hour, minute):
                return
            for key, position in list(manager.positions.items()):
                try:
                    await manager._sell(position, position.quantity)
                    await manager.audit('EOD_FLATTEN', key)
                except Exception:
                    await manager.audit('EOD_FLATTEN_FAILED', key)
        except Exception:
            await manager.audit('EOD_FLATTEN_FAILED', 'Invalid flatten_before_close_et or timezone')

    @classmethod
    async def monitor(cls, manager):
        async with manager._lock:
            await cls.sync_pending(manager)
            await cls.sync_native_stops(manager)
            await cls.maybe_flatten_for_close(manager)
            quoted = set()
            trailing = Decimal(getattr(manager.risk.settings, 'trailing_stop', 0) or 0)
            for key, position in list(manager.positions.items()):
                try:
                    quote = validate_contract(position.contract, [await manager.broker.get_quote(position.contract)],
                        max_spread=Decimal(1), max_age=manager.risk.settings.effective_max_quote_age())
                    position.mark = quote.bid
                    if trailing > 0 and position.mark > 0:
                        trail = position.mark * (1 - trailing)
                        prior_stop = position.stop_price
                        position.stop_price = max(position.stop_price, trail)
                        if position.stop_price > prior_stop and getattr(position, 'broker_stop_order_id', None):
                            await manager.ensure_native_stop(position, replace=True)
                    quoted.add(key)
                except Exception:
                    if manager.risk.state in (BotState.RUNNING, BotState.PAUSED):
                        manager.risk.state = BotState.RECONCILIATION_REQUIRED
                    await manager.audit('MONITOR_FAILED', f'Quote unavailable: {key}; other positions still monitored')
            await manager.refresh_realized()
            prior = manager.risk.state
            await manager.update_risk()
            if prior == BotState.RUNNING and manager.risk.state == BotState.PAUSED and getattr(manager.risk.settings, 'profit_action', 'notify') == 'pause':
                await manager.audit('PROFIT_TARGET_PAUSE', str(manager.risk.settings.daily_profit_target))
                await manager.notify('trim', f'Daily profit target reached; entries paused')
            elif prior == BotState.RUNNING and manager.risk.state == BotState.PAUSED_CIRCUIT_BREAKER:
                await manager.notify('circuit', 'Daily loss limit reached; entries halted')
            trim_fraction = Decimal(getattr(manager.risk.settings, 'trim_fraction', Decimal('0.50')) or Decimal('0.50'))
            for key, position in list(manager.positions.items()):
                if key not in quoted:
                    continue
                resting = [o for o in manager.pending.values() if o.request.contract.key == key]
                if resting:
                    if position.mark > position.stop_price:
                        continue
                    for pending in resting:
                        try:
                            result = await manager.broker.cancel_order(pending.id)
                            await manager._record_fill(result)
                            if result.status in ('CANCELLED', 'FILLED', 'REJECTED'):
                                manager.pending.pop(pending.id, None)
                                if hasattr(manager, 'pending_since'):
                                    manager.pending_since.pop(pending.id, None)
                                await manager.audit('ORDER_ACK', json.dumps({'id': result.id, 'client_order_id': result.request.client_order_id, 'status': result.status}))
                        except Exception:
                            await manager.audit('EXIT_FAILED', f'Cannot resolve residual order: {pending.id}')
                    if any(o.request.contract.key == key for o in manager.pending.values()) or key not in manager.positions:
                        continue
                    position = manager.positions[key]
                levels = manager.risk.levels(position.average_price, manager.risk.settings.stop_loss)
                try:
                    if position.mark <= position.stop_price:
                        # Prefer broker-native STOP_LOSS when resting; software exit is backup only.
                        if getattr(position, 'broker_stop_order_id', None):
                            await manager.audit('SOFTWARE_STOP_DEFERRED', json.dumps({
                                'contract': key, 'native_stop': position.broker_stop_order_id,
                            }))
                        else:
                            await manager._sell(position, position.quantity)
                            await manager.notify('stop_loss', f'Stop exit submitted: {key}')
                    elif position.mark >= levels['target2']:
                        await manager._sell(position, position.quantity)
                        await manager.notify('trim', f'Final target exit submitted: {key}')
                    elif position.stage == 0 and position.mark >= levels['target1']:
                        qty = max(1, int((Decimal(position.quantity) * trim_fraction).to_integral_value(rounding=ROUND_FLOOR)))
                        qty = min(qty, position.quantity)
                        await manager._sell(position, qty)
                        await manager.notify('trim', f'First target trim submitted: {key}')
                except Exception:
                    if manager.risk.state in (BotState.RUNNING, BotState.PAUSED):
                        manager.risk.state = BotState.RECONCILIATION_REQUIRED
                    await manager.audit('EXIT_FAILED', key)
            async with manager.db.sessions.begin() as session:
                await manager.save_positions(session)
            await manager.event('POSITION_UPDATED', [p.model_dump(mode='json') for p in manager.positions.values()])
