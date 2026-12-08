import json
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from decimal import Decimal
from sqlalchemy import select
from src.models.db_models import AuditLog, TradeRow
from src.models.schemas import Order, OrderRequest, Position
from src.risk.risk_manager import BotState


TRADING_DAY_TZ = ZoneInfo('America/New_York')


def trading_day_start(now: datetime | None = None) -> datetime:
    """Start of the current trading day as a UTC instant (ET midnight)."""
    current = now.astimezone(TRADING_DAY_TZ) if now is not None else datetime.now(TRADING_DAY_TZ)
    return current.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)


class OrderRecovery:
    @staticmethod
    async def recover_orders(broker, risk, db, fills, pending, record_fill_cb, audit_cb):
        async with db.sessions() as session:
            logs = (await session.scalars(select(AuditLog).where(AuditLog.event.in_(['ORDER_INTENT', 'ORDER_ACK'])).order_by(AuditLog.id))).all()
        intents, acks = {}, {}
        for log in logs:
            if log.event == 'ORDER_INTENT':
                req = OrderRequest.model_validate_json(log.detail)
                intents[req.client_order_id] = req
            else:
                ack = json.loads(log.detail)
                acks[ack.get('client_order_id', ack['id'])] = ack
        for client_id, request in intents.items():
            ack = acks.get(client_id)
            if ack is None:
                risk.state = BotState.RECONCILIATION_REQUIRED
                await audit_cb('ORDER_UNCERTAIN', client_id)
                continue
            if ack['status'] not in ('PENDING', 'PARTIAL'):
                continue
            order_id = ack['id']
            filled = fills.get(order_id, (0, 0, 0))[0]
            if filled >= request.quantity:
                continue
            from src.brokers.paper import PaperBroker
            if isinstance(broker, PaperBroker):
                broker._orders[order_id] = Order(id=order_id, request=request, status='PENDING')
            elif hasattr(broker, '_requests'):
                broker._requests[order_id] = request
            order = await broker.get_order(order_id)
            await record_fill_cb(order)
            if order.status in ('PENDING', 'PARTIAL'):
                pending[order.id] = order
        for order in await broker.get_orders():
            if order.status in ('PENDING', 'PARTIAL'):
                pending[order.id] = order
                if order.request.client_order_id not in intents:
                    risk.state = BotState.RECONCILIATION_REQUIRED
                    await audit_cb('ORDER_UNCERTAIN', 'Broker reports an unmanaged open order')

    @staticmethod
    async def clear_orphan_orders(broker, db, history, pending, audit_cb, *, only_acked=True):
        """Cancel DB Working rows the broker no longer reports as open.

        Startup uses only_acked=True so durable PENDING rows that never reached the
        broker (history-only / interrupted place) are left for operator review.
        Explicit reconcile (only_acked=False) clears all DB Working ghosts.
        """
        from src.models.db_models import OrderRow
        try:
            live_ids = {o.id for o in await broker.get_orders()}
        except Exception:
            await audit_cb('ORPHAN_SWEEP_SKIPPED', 'Broker open-orders unavailable')
            return
        live_ids |= set(pending)
        acked_ids = None
        if only_acked:
            async with db.sessions() as session:
                logs = (await session.scalars(select(AuditLog).where(AuditLog.event == 'ORDER_ACK'))).all()
            acked_ids = set()
            for log in logs:
                try:
                    ack = json.loads(log.detail)
                except (TypeError, json.JSONDecodeError):
                    continue
                if ack.get('status') in ('PENDING', 'PARTIAL') and ack.get('id'):
                    acked_ids.add(ack['id'])
        async with db.sessions() as session:
            rows = (await session.scalars(
                select(OrderRow).where(OrderRow.status.in_(['PENDING', 'PARTIAL']))
            )).all()
        for row in rows:
            if row.id in live_ids:
                continue
            if acked_ids is not None and row.id not in acked_ids:
                continue
            try:
                await broker.get_order(row.id)
                continue
            except Exception:
                pass
            await history.order_status(row.id, 'CANCELLED')
            pending.pop(row.id, None)
            await audit_cb('ORPHAN_ORDER_CLEARED', row.id)

    @staticmethod
    async def refresh_realized(db) -> Decimal:
        midnight = trading_day_start()
        async with db.sessions() as session:
            values = (await session.scalars(select(TradeRow.pnl).where(TradeRow.created_at >= midnight))).all()
        return sum((Decimal(value) for value in values), Decimal(0))

    @staticmethod
    def apply_fill_accounting(positions: dict, risk, req: OrderRequest, qty: int, price: Decimal, fee: Decimal) -> Decimal:
        key = req.contract.key
        existing = positions.get(key)
        pnl = -fee
        if req.side == 'BUY':
            if existing:
                total = existing.quantity + qty
                existing.average_price = (existing.average_price * existing.quantity + price * qty) / total
                existing.quantity = total
                existing.stage = 0
                existing.stop_price = risk.levels(existing.average_price, risk.settings.stop_loss)['stop']
            else:
                positions[key] = Position(contract=req.contract, quantity=qty, average_price=price,
                    mark=price, stop_price=risk.levels(price, risk.settings.stop_loss)['stop'])
        else:
            if existing is None or qty > existing.quantity:
                risk.state = BotState.RECONCILIATION_REQUIRED
                raise ValueError('Broker sold quantity exceeds local position')
            pnl += (price - existing.average_price) * qty * 100
            existing.quantity -= qty
            if not existing.quantity:
                del positions[key]
            elif price >= existing.average_price * Decimal('1.10'):
                existing.stage = 1
                existing.stop_price = max(existing.stop_price, existing.average_price)
        return pnl

    @staticmethod
    async def execute_kill_switch(broker, risk, pending, record_fill_cb, audit_cb):
        risk.state = BotState.EMERGENCY_STOP
        await audit_cb('EMERGENCY_STOP', 'Operator requested cancellation and liquidation')
        errors = []
        for order in await broker.get_orders():
            if order.status in ('PENDING', 'PARTIAL'):
                try:
                    result = await broker.cancel_order(order.id)
                    await record_fill_cb(result)
                    if result.status in ('FILLED', 'CANCELLED', 'REJECTED'):
                        pending.pop(order.id, None)
                        await audit_cb('ORDER_ACK', json.dumps({'id': result.id, 'client_order_id': result.request.client_order_id, 'status': result.status}))
                    else:
                        errors.append(f'Cancellation unconfirmed: {order.id}')
                except Exception:
                    errors.append(f'Cancellation failed: {order.id}')
        for position in await broker.get_positions():
            try:
                order = await broker.close_position(position.contract)
                await record_fill_cb(order)
                if order.status != 'FILLED':
                    errors.append(f'Liquidation pending: {position.contract.key}')
                    pending[order.id] = order
            except Exception:
                errors.append(f'Liquidation failed: {position.contract.key}')
        remaining_orders = await broker.get_orders()
        remaining_positions = await broker.get_positions()
        if any(o.status in ('PENDING', 'PARTIAL') for o in remaining_orders) or remaining_positions:
            errors.append('Broker still reports open orders or positions; verify in broker application')
        await audit_cb('EMERGENCY_RESULT', json.dumps(errors))
        return {'state': risk.state, 'errors': errors, 'complete': not errors}
