import json
from decimal import Decimal
from src.parsers.chain_validator import validate_contract
from src.risk.risk_manager import BotState


class PositionMonitor:
    @staticmethod
    async def sync_pending(manager):
        for order_id in list(manager.pending):
            try:
                order = await manager.broker.get_order(order_id)
                await manager._record_fill(order)
                if order.status in ('FILLED', 'CANCELLED', 'REJECTED'):
                    del manager.pending[order_id]
                    await manager.audit('ORDER_ACK', json.dumps({'id': order.id, 'client_order_id': order.request.client_order_id, 'status': order.status}))
            except Exception:
                if manager.risk.state in (BotState.RUNNING, BotState.PAUSED):
                    manager.risk.state = BotState.RECONCILIATION_REQUIRED
                await manager.audit('MONITOR_FAILED', f'Order status unavailable: {order_id}')

    @classmethod
    async def monitor(cls, manager):
        async with manager._lock:
            await cls.sync_pending(manager)
            quoted = set()
            for key, position in list(manager.positions.items()):
                try:
                    quote = validate_contract(position.contract, [await manager.broker.get_quote(position.contract)],
                        max_spread=Decimal(1), max_age=manager.risk.settings.effective_max_quote_age())
                    position.mark = quote.bid
                    quoted.add(key)
                except Exception:
                    if manager.risk.state in (BotState.RUNNING, BotState.PAUSED):
                        manager.risk.state = BotState.RECONCILIATION_REQUIRED
                    await manager.audit('MONITOR_FAILED', f'Quote unavailable: {key}; other positions still monitored')
            await manager.refresh_realized()
            await manager.update_risk()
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
                                await manager.audit('ORDER_ACK', json.dumps({'id': result.id, 'client_order_id': result.request.client_order_id, 'status': result.status}))
                        except Exception:
                            await manager.audit('EXIT_FAILED', f'Cannot resolve residual order: {pending.id}')
                    if any(o.request.contract.key == key for o in manager.pending.values()) or key not in manager.positions:
                        continue
                    position = manager.positions[key]
                levels = manager.risk.levels(position.average_price, manager.risk.settings.stop_loss)
                try:
                    if position.mark <= position.stop_price:
                        await manager._sell(position, position.quantity)
                        await manager.notify('stop_loss', f'Stop exit submitted: {key}')
                    elif position.mark >= levels['target2']:
                        await manager._sell(position, position.quantity)
                        await manager.notify('trim', f'Final target exit submitted: {key}')
                    elif position.stage == 0 and position.mark >= levels['target1']:
                        await manager._sell(position, max(1, position.quantity // 2))
                        await manager.notify('trim', f'First target trim submitted: {key}')
                except Exception:
                    if manager.risk.state in (BotState.RUNNING, BotState.PAUSED):
                        manager.risk.state = BotState.RECONCILIATION_REQUIRED
                    await manager.audit('EXIT_FAILED', key)
            async with manager.db.sessions.begin() as session:
                await manager.save_positions(session)
            await manager.event('POSITION_UPDATED', [p.model_dump(mode='json') for p in manager.positions.values()])
