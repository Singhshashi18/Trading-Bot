import asyncio
import json
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from sqlalchemy import select, delete
from src.models.db_models import AuditLog, PositionRow, TradeRow, ProcessedMessage
from src.models.schemas import OrderRequest, Position, SignalAction
from src.risk.risk_manager import BotState
from src.parsers.chain_validator import validate_contract


class OrderManager:
    def __init__(self, broker, risk, database, emit=None, notifier=None):
        self.broker, self.risk, self.db = broker, risk, database
        self.emit, self.notifier = emit, notifier
        self.positions = {}
        self.realized = Decimal(0)
        self.pending = {}
        self._recorded = set()
        self._lock = asyncio.Lock()

    async def audit(self, event, detail):
        async with self.db.sessions.begin() as session:
            session.add(AuditLog(event=event, detail=detail))

    async def event(self, kind, payload):
        if self.emit:
            await self.emit(kind, payload)

    async def initialize(self):
        await self.db.initialize()
        async with self.db.sessions() as session:
            rows = (await session.scalars(select(PositionRow))).all()
            self.positions = {row.contract_key: Position.model_validate_json(row.payload) for row in rows}
            self._recorded = set((await session.scalars(select(TradeRow.id))).all())
        # Broker state must be explicitly reconciled before accepting entries.
        await self.refresh_realized()

    async def refresh_realized(self):
        midnight = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        async with self.db.sessions() as session:
            values = (await session.scalars(select(TradeRow.pnl).where(TradeRow.created_at >= midnight))).all()
        self.realized = sum((Decimal(value) for value in values), Decimal(0))

    async def save_positions(self, session):
        await session.execute(delete(PositionRow))
        session.add_all([PositionRow(contract_key=key, payload=p.model_dump_json()) for key, p in self.positions.items()])

    async def _record_fill(self, order):
        if order.status != 'FILLED' or order.id in self._recorded:
            return
        if order.fill_price is None or order.filled_quantity <= 0:
            self.risk.state = BotState.RECONCILIATION_REQUIRED
            raise ValueError('Broker fill lacks price or quantity')
        req, price, qty = order.request, order.fill_price, order.filled_quantity
        key = req.contract.key
        existing = self.positions.get(key)
        pnl = -order.fee
        if req.side == 'BUY':
            if existing:
                total = existing.quantity + qty
                existing.average_price = (existing.average_price * existing.quantity + price * qty) / total
                existing.quantity = total
                existing.stage = 0
                existing.stop_price = self.risk.levels(existing.average_price, self.risk.settings.stop_loss)['stop']
            else:
                self.positions[key] = Position(contract=req.contract, quantity=qty, average_price=price,
                    mark=price, stop_price=self.risk.levels(price, self.risk.settings.stop_loss)['stop'])
        else:
            if existing is None or qty > existing.quantity:
                self.risk.state = BotState.RECONCILIATION_REQUIRED
                raise ValueError('Broker sold quantity exceeds local position')
            pnl += (price - existing.average_price) * qty * 100
            existing.quantity -= qty
            if not existing.quantity:
                del self.positions[key]
        try:
            async with self.db.sessions.begin() as session:
                session.add(TradeRow(id=order.id, contract_key=key, side=req.side, quantity=qty,
                    price=price, fee=order.fee, pnl=pnl))
                await self.save_positions(session)
        except Exception:
            self.risk.state = BotState.RECONCILIATION_REQUIRED
            raise
        self._recorded.add(order.id)
        await self.refresh_realized()
        await self.event('ORDER_FILLED', {'order_id': order.id, 'side': req.side, 'quantity': qty, 'price': str(price)})
        if self.notifier:
            try:
                await asyncio.to_thread(self.notifier.notify, 'filled', f'{req.side} {qty} {key} @ {price}')
            except RuntimeError:
                await self.audit('NOTIFICATION_FAILED', 'Discord order notification failed')

    async def _place(self, request):
        await self.audit('ORDER_INTENT', request.model_dump_json())
        try:
            order = await self.broker.place_limit_order(request)
            if order.status == 'PARTIAL':
                self.risk.state = BotState.RECONCILIATION_REQUIRED
                raise ValueError('Partial broker fill requires reconciliation')
            if order.status == 'PENDING':
                self.pending[order.id] = order
            await self._record_fill(order)
            await self.audit('ORDER_ACK', json.dumps({'id': order.id, 'status': order.status}))
            return order
        except Exception:
            # An HTTP timeout may occur after the broker accepted an order. Never retry blindly.
            self.risk.state = BotState.RECONCILIATION_REQUIRED
            await self.audit('ORDER_UNCERTAIN', request.client_order_id)
            raise

    async def handle(self, signal):
        async with self._lock:
            await self.refresh_realized()
            if signal.action in (SignalAction.ENTRY, SignalAction.RELOAD):
                chain = await self.broker.get_option_chain(signal.contract.symbol)
                quote = validate_contract(signal.contract, chain, max_spread=self.risk.settings.max_spread, max_age=self.risk.settings.max_quote_age)
                # Pending orders reserve the whole slot and are not layered into.
                if any(o.request.side == 'BUY' for o in self.pending.values()):
                    raise ValueError('Entry pending; await broker reconciliation')
                cash = await self.broker.get_balance()
                # Reserve a conservative transaction-fee cushion before sizing.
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
            position = self._resolve(signal.contract)
            if signal.action == SignalAction.MOVE_STOP_BREAKEVEN:
                position.stop_price = max(position.stop_price, position.average_price)
                async with self.db.sessions.begin() as session:
                    await self.save_positions(session)
                return {'status': 'STOP_UPDATED'}
            quantity = max(1, position.quantity // 2) if signal.action == SignalAction.TRIM else position.quantity
            return await self._sell(position, quantity)

    def _resolve(self, contract):
        if contract:
            position = self.positions.get(contract.key)
            if position is None:
                raise ValueError('Position not found')
            return position
        if len(self.positions) != 1:
            raise ValueError('Follow-up requires exactly one unambiguous open position')
        return next(iter(self.positions.values()))

    async def _sell(self, position, quantity):
        if any(o.request.contract.key == position.contract.key for o in self.pending.values()):
            raise ValueError('Order already pending for this position')
        quote = validate_contract(position.contract, await self.broker.get_option_chain(position.contract.symbol),
            max_spread=self.risk.settings.max_spread, max_age=self.risk.settings.max_quote_age)
        if quote.bid <= 0:
            raise ValueError('No executable bid')
        return await self._place(OrderRequest(contract=position.contract, side='SELL', quantity=quantity,
            limit_price=quote.bid, reference_price=quote.bid))

    async def monitor(self):
        async with self._lock:
            for order_id in list(self.pending):
                order = await self.broker.get_order(order_id)
                await self._record_fill(order)
                if order.status in ('FILLED', 'CANCELLED', 'REJECTED'):
                    del self.pending[order_id]
                elif order.status == 'PARTIAL':
                    self.risk.state = BotState.RECONCILIATION_REQUIRED
            for position in list(self.positions.values()):
                quote = validate_contract(position.contract, await self.broker.get_option_chain(position.contract.symbol),
                    max_spread=self.risk.settings.max_spread, max_age=self.risk.settings.max_quote_age)
                position.mark = quote.bid
            await self.refresh_realized()
            old_state = self.risk.state
            self.risk.update_pnl(self.realized, sum((p.unrealized_pnl for p in self.positions.values()), Decimal(0)))
            if old_state != self.risk.state:
                await self.audit('CIRCUIT_BREAKER_TRIGGERED', str(self.realized))
                await self.event('CIRCUIT_BREAKER_TRIGGERED', {'state': self.risk.state})
                for order in await self.broker.get_orders():
                    if order.status == 'PENDING' and order.request.side == 'BUY':
                        await self.broker.cancel_order(order.id)
            for key, position in list(self.positions.items()):
                if any(o.request.contract.key == key for o in self.pending.values()):
                    continue
                levels = self.risk.levels(position.average_price, self.risk.settings.stop_loss)
                if position.mark <= position.stop_price:
                    await self._sell(position, position.quantity)
                elif position.mark >= levels['target2']:
                    await self._sell(position, position.quantity)
                elif position.stage == 0 and position.mark >= levels['target1']:
                    order = await self._sell(position, max(1, position.quantity // 2))
                    if order.status == 'FILLED' and key in self.positions:
                        position.stage = 1
                        position.stop_price = max(position.stop_price, position.average_price)
            async with self.db.sessions.begin() as session:
                await self.save_positions(session)
            await self.event('POSITION_UPDATED', [p.model_dump(mode='json') for p in self.positions.values()])

    async def kill_switch(self):
        async with self._lock:
            self.risk.state = BotState.EMERGENCY_STOP
            await self.audit('EMERGENCY_STOP', 'Operator requested cancellation and liquidation')
            errors = []
            for order in await self.broker.get_orders():
                if order.status in ('PENDING', 'PARTIAL'):
                    try:
                        await self.broker.cancel_order(order.id)
                        self.pending.pop(order.id, None)
                    except Exception:
                        errors.append(f'Cancellation failed: {order.id}')
            for position in await self.broker.get_positions():
                try:
                    order = await self.broker.close_position(position.contract)
                    await self._record_fill(order)
                    if order.status != 'FILLED':
                        errors.append(f'Liquidation pending: {position.contract.key}')
                        self.pending[order.id] = order
                except Exception:
                    errors.append(f'Liquidation failed: {position.contract.key}')
            await self.audit('EMERGENCY_RESULT', json.dumps(errors))
            return {'state': self.risk.state, 'errors': errors, 'complete': not errors}
