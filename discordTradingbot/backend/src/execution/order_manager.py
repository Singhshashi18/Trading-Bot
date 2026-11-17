import asyncio
import json
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from sqlalchemy import select, delete
from src.execution.order_recovery import OrderRecovery
from src.history import DurableHistory
from src.execution.position_monitor import PositionMonitor
from src.models.db_models import AuditLog, PositionRow, TradeRow, ProcessedMessage
from src.models.schemas import OrderRequest, Position, SignalAction
from src.risk.risk_manager import BotState
from src.parsers.chain_validator import validate_contract


class OrderManager:
    def __init__(self, broker, risk, database, emit=None, notifier=None):
        self.broker, self.risk, self.db = broker, risk, database
        self.history = DurableHistory(database)
        self.emit, self.notifier = emit, notifier
        self.positions = {}
        self.realized = Decimal(0)
        self.pending = {}
        self.pending_since = {}
        self._recorded = set()
        self._fills = {}
        self._lock = asyncio.Lock()

    async def audit(self, event, detail):
        async with self.db.sessions.begin() as session:
            session.add(AuditLog(event=event, detail=detail))
        if event == 'ORDER_ACK':
            ack = json.loads(detail)
            await self.history.order_status(ack['id'], ack['status'])

    async def event(self, kind, payload):
        if self.emit:
            await self.emit(kind, payload)

    async def initialize(self):
        await self.db.initialize()
        async with self.db.sessions() as session:
            rows = (await session.scalars(select(PositionRow))).all()
            self.positions = {row.contract_key: Position.model_validate_json(row.payload) for row in rows}
            trades = (await session.scalars(select(TradeRow))).all()
            self._recorded = {row.id for row in trades}
            for row in trades:
                order_id = row.id.rsplit(':', 1)[0]
                qty, notional, fee = self._fills.get(order_id, (0, Decimal(0), Decimal(0)))
                self._fills[order_id] = (qty + row.quantity, notional + Decimal(row.price) * row.quantity, fee + Decimal(row.fee))
        await self.refresh_realized()

    async def recover_orders(self):
        await OrderRecovery.recover_orders(self.broker, self.risk, self.db, self._fills, self.pending, self._record_fill, self.audit)

    async def refresh_realized(self):
        self.realized = await OrderRecovery.refresh_realized(self.db)

    async def save_positions(self, session):
        await session.execute(delete(PositionRow))
        session.add_all([PositionRow(contract_key=key, payload=p.model_dump_json()) for key, p in self.positions.items()])

    async def _record_fill(self, order):
        await self.history.save_order(order)
        prior_qty, prior_notional, prior_fee = self._fills.get(order.id, (0, Decimal(0), Decimal(0)))
        if order.filled_quantity <= prior_qty:
            return
        if order.fill_price is None or order.filled_quantity <= 0:
            self.risk.state = BotState.RECONCILIATION_REQUIRED
            raise ValueError('Broker fill lacks price or quantity')
        req = order.request
        qty = order.filled_quantity - prior_qty
        price = (order.fill_price * order.filled_quantity - prior_notional) / qty
        fee = max(Decimal(0), order.fee - prior_fee)
        pnl = OrderRecovery.apply_fill_accounting(self.positions, self.risk, req, qty, price, fee)
        trade_id = f'{order.id}:{order.filled_quantity}'
        try:
            async with self.db.sessions.begin() as session:
                session.add(TradeRow(id=trade_id, contract_key=req.contract.key, side=req.side, quantity=qty,
                    price=price, fee=fee, pnl=pnl))
                await self.save_positions(session)
        except Exception:
            self.risk.state = BotState.RECONCILIATION_REQUIRED
            raise
        self._recorded.add(trade_id)
        self._fills[order.id] = (order.filled_quantity, order.fill_price * order.filled_quantity, order.fee)
        await self.refresh_realized()
        await self.event('ORDER_FILLED', {'order_id': order.id, 'side': req.side, 'quantity': qty, 'price': str(price)})
        if self.notifier:
            try:
                await asyncio.to_thread(self.notifier.notify, 'filled', f'{req.side} {qty} {req.contract.key} @ {price}')
            except RuntimeError:
                await self.audit('NOTIFICATION_FAILED', 'Discord order notification failed')

    async def _place(self, request):
        await self.audit('ORDER_INTENT', request.model_dump_json())
        try:
            order = await self.broker.place_limit_order(request)
            if order.status in ('PENDING', 'PARTIAL'):
                self.pending[order.id] = order
                self.pending_since[order.id] = datetime.now(timezone.utc)
            await self._record_fill(order)
            await self.audit('ORDER_ACK', json.dumps({'id': order.id, 'client_order_id': request.client_order_id, 'status': order.status}))
            return order
        except Exception:
            self.risk.state = BotState.RECONCILIATION_REQUIRED
            await self.audit('ORDER_UNCERTAIN', request.client_order_id)
            raise

    async def handle(self, signal):
        async with self._lock:
            await self.refresh_realized()
            if signal.action in (SignalAction.ENTRY, SignalAction.RELOAD):
                quote = validate_contract(signal.contract, [await self.broker.validate_contract(signal.contract)], max_spread=self.risk.settings.max_spread, max_age=self.risk.settings.effective_max_quote_age())
                if any(o.request.side == 'BUY' for o in self.pending.values()):
                    raise ValueError('Entry pending; await broker reconciliation')
                await self.update_risk()
                cash = await self.broker.get_balance()
                quantity = self.risk.size_entry(signal, quote.ask, max(Decimal(0), cash - Decimal('10')),
                    list(self.positions.values()), self.realized)
                digest = self.risk.fingerprint(signal)
                async with self.db.sessions.begin() as session:
                    prior = await session.get(ProcessedMessage, digest)
                    now = datetime.now(timezone.utc)
                    if prior and prior.processed_at.replace(tzinfo=timezone.utc) > now - timedelta(seconds=300):
                        raise ValueError('Persistent duplicate signal')
                    if prior:
                        await session.delete(prior)
                        await session.flush()
                    session.add(ProcessedMessage(digest=digest, processed_at=now))
                self.risk.remember(signal)
                return await self._place(OrderRequest(contract=signal.contract, side='BUY', quantity=quantity,
                    limit_price=signal.limit_price, reference_price=signal.limit_price))
            position = self._resolve(signal.contract, getattr(signal, 'symbol', None))
            if signal.action == SignalAction.MOVE_STOP_BREAKEVEN:
                position.stop_price = max(position.stop_price, position.average_price)
                async with self.db.sessions.begin() as session:
                    await self.save_positions(session)
                return {'status': 'STOP_UPDATED'}
            quantity = max(1, position.quantity // 2) if signal.action == SignalAction.TRIM else position.quantity
            return await self._sell(position, quantity)

    def _resolve(self, contract, symbol=None):
        if contract and contract.key in self.positions:
            return self.positions[contract.key]
        target = (contract.symbol if contract else symbol or '').upper()
        if target:
            matched = [p for p in self.positions.values() if p.contract.symbol.upper() == target]
            if len(matched) == 1:
                return matched[0]
            if len(matched) > 1:
                raise ValueError(f'Multiple open positions for {target}; contract required')
            raise ValueError(f'Position not found for {target}')
        if len(self.positions) == 1:
            return next(iter(self.positions.values()))
        raise ValueError('Follow-up requires exactly one unambiguous open position')

    async def _sell(self, position, quantity):
        if any(o.request.contract.key == position.contract.key for o in self.pending.values()):
            raise ValueError('Order already pending for this position')
        quote = validate_contract(position.contract, [await self.broker.get_quote(position.contract)],
            max_spread=Decimal(1), max_age=self.risk.settings.effective_max_quote_age())
        if quote.bid <= 0:
            raise ValueError('No executable bid')
        return await self._place(OrderRequest(contract=position.contract, side='SELL', quantity=quantity,
            limit_price=quote.bid, reference_price=quote.bid))

    async def update_risk(self):
        self.risk.update_pnl(self.realized, sum((p.unrealized_pnl for p in self.positions.values()), Decimal(0)))
        if self.risk.state == BotState.PAUSED_CIRCUIT_BREAKER:
            async with self.db.sessions() as session:
                prior = await session.scalar(select(AuditLog).where(AuditLog.event == 'CIRCUIT_BREAKER_TRIGGERED').limit(1))
            if prior is None:
                await self.audit('CIRCUIT_BREAKER_TRIGGERED', str(self.realized))
                await self.event('CIRCUIT_BREAKER_TRIGGERED', {'state': self.risk.state})
                await self.notify('circuit_breaker', 'Daily loss threshold reached; entries locked')
            for order in await self.broker.get_orders():
                if order.status in ('PENDING', 'PARTIAL') and order.request.side == 'BUY':
                    try:
                        result = await self.broker.cancel_order(order.id)
                        await self._record_fill(result)
                        if result.status in ('FILLED', 'CANCELLED', 'REJECTED'):
                            self.pending.pop(order.id, None)
                            await self.audit('ORDER_ACK', json.dumps({'id': result.id, 'client_order_id': result.request.client_order_id, 'status': result.status}))
                    except Exception:
                        await self.audit('EXIT_FAILED', f'Circuit breaker cancellation failed: {order.id}')

    async def notify(self, kind, text):
        if self.notifier:
            try:
                await asyncio.to_thread(self.notifier.notify, kind, text)
            except RuntimeError:
                await self.audit('NOTIFICATION_FAILED', kind)

    async def sync_pending(self):
        await PositionMonitor.sync_pending(self)

    async def monitor(self):
        await PositionMonitor.monitor(self)

    async def kill_switch(self):
        async with self._lock:
            return await OrderRecovery.execute_kill_switch(
                self.broker, self.risk, self.pending, self._record_fill, self.audit
            )
