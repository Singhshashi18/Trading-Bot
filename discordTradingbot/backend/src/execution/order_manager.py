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
from uuid import uuid4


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

    @property
    def software_stops_only(self) -> bool:
        return not any(getattr(p, 'broker_stop_order_id', None) for p in self.positions.values())

    @property
    def protection_mode(self) -> str:
        return 'software_polling' if self.software_stops_only else 'broker_native_with_software_backup'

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
        await OrderRecovery.clear_orphan_orders(self.broker, self.db, self.history, self.pending, self.audit)
        await self.restore_native_stops()

    async def restore_native_stops(self):
        """After restart: re-link resting broker stops, or place missing ones so protection survives outages."""
        open_stops = {}
        try:
            for order in await self.broker.get_orders():
                if order.status not in ('PENDING', 'PARTIAL'):
                    continue
                if getattr(order.request, 'order_type', 'LIMIT') != 'STOP_LOSS':
                    continue
                open_stops[order.request.contract.key] = order.id
        except Exception as exc:
            await self.audit('NATIVE_STOP_RESTORE_SKIPPED', str(exc))
            return
        for key, position in list(self.positions.items()):
            linked = getattr(position, 'broker_stop_order_id', None)
            if linked:
                continue
            if key in open_stops:
                position.broker_stop_order_id = open_stops[key]
                await self.audit('NATIVE_STOP_RELINKED', json.dumps({'id': open_stops[key], 'contract': key}))
                continue
            await self.ensure_native_stop(position, replace=False)
        async with self.db.sessions.begin() as session:
            await self.save_positions(session)

    async def refresh_realized(self):
        self.realized = await OrderRecovery.refresh_realized(self.db)

    async def save_positions(self, session):
        await session.execute(delete(PositionRow))
        session.add_all([PositionRow(contract_key=key, payload=p.model_dump_json()) for key, p in self.positions.items()])

    async def clear_orphan_order(self, order_id: str):
        """Mark a DB Working order CANCELLED when the broker no longer has it."""
        from src.models.db_models import OrderRow
        async with self.db.sessions() as session:
            row = await session.get(OrderRow, order_id)
            if row is None or row.status not in ('PENDING', 'PARTIAL'):
                return None
        live_ids = {o.id for o in await self.broker.get_orders()}
        if order_id in live_ids or order_id in self.pending:
            return None
        try:
            await self.broker.get_order(order_id)
            return None
        except Exception:
            pass
        await self.history.order_status(order_id, 'CANCELLED')
        self.pending.pop(order_id, None)
        self.pending_since.pop(order_id, None)
        await self.audit('ORPHAN_ORDER_CLEARED', order_id)
        return {'id': order_id, 'status': 'CANCELLED', 'orphan': True}

    async def _cancel_native_stop(self, position: Position):
        stop_id = getattr(position, 'broker_stop_order_id', None)
        if not stop_id:
            return
        try:
            result = await self.broker.cancel_order(stop_id)
            await self.history.save_order(result)
            await self.audit('NATIVE_STOP_CANCELLED', json.dumps({'id': stop_id, 'contract': position.contract.key}))
        except Exception as exc:
            await self.audit('NATIVE_STOP_CANCEL_FAILED', f'{stop_id}: {exc}')
        position.broker_stop_order_id = None

    async def ensure_native_stop(self, position: Position, replace: bool = False):
        """Place or replace a broker-native STOP_LOSS for the open long. Software exit remains as backup."""
        if position.quantity <= 0 or position.stop_price <= 0:
            return None
        existing = getattr(position, 'broker_stop_order_id', None)
        if existing and not replace:
            return existing
        if existing and replace:
            await self._cancel_native_stop(position)
        cid = uuid4().hex[:32]
        try:
            order = await self.broker.place_stop_order(position.contract, position.quantity, position.stop_price, cid)
            position.broker_stop_order_id = order.id
            await self.history.save_order(order)
            await self.audit('NATIVE_STOP_PLACED', json.dumps({
                'id': order.id, 'contract': position.contract.key,
                'stop_price': str(position.stop_price), 'quantity': position.quantity,
            }))
            async with self.db.sessions.begin() as session:
                await self.save_positions(session)
            return order.id
        except NotImplementedError:
            await self.audit('NATIVE_STOP_UNSUPPORTED', position.contract.key)
            return None
        except Exception as exc:
            await self.audit('NATIVE_STOP_FAILED', f'{position.contract.key}: {exc}')
            return None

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
        key = req.contract.key
        was_buy = req.side == 'BUY'
        prior_pos = self.positions.get(key)
        prior_stop_id = getattr(prior_pos, 'broker_stop_order_id', None) if prior_pos else None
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
        if was_buy and key in self.positions:
            await self.ensure_native_stop(self.positions[key], replace=bool(prior_stop_id))
        elif not was_buy:
            if key not in self.positions:
                # Position closed — stop already filled or needs cancel bookkeeping
                pass
            elif key in self.positions:
                pos = self.positions[key]
                if getattr(order.request, 'order_type', 'LIMIT') == 'STOP_LOSS':
                    pos.broker_stop_order_id = None
                elif prior_stop_id and getattr(pos, 'broker_stop_order_id', None) == prior_stop_id:
                    # Qty changed via discretionary sell — resize native stop
                    await self.ensure_native_stop(pos, replace=True)
                async with self.db.sessions.begin() as session:
                    await self.save_positions(session)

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
                # ENTRY must not silently pyramid; RELOAD is the only intentional add.
                if signal.action == SignalAction.ENTRY and signal.contract.key in self.positions:
                    raise ValueError('Already long this contract; duplicate ENTRY blocked (use RELOAD to add)')
                await self.update_risk()
                cash = await self.broker.get_balance()
                quantity = self.risk.size_entry(signal, quote.ask, max(Decimal(0), cash - Decimal('10')),
                    list(self.positions.values()), self.realized)
                digest = self.risk.fingerprint(signal)
                contract_digest = self.risk.contract_entry_fingerprint(signal)
                now = datetime.now(timezone.utc)
                async with self.db.sessions.begin() as session:
                    for key in (digest, contract_digest):
                        prior = await session.get(ProcessedMessage, key)
                        if prior and prior.processed_at.replace(tzinfo=timezone.utc) > now - timedelta(seconds=300):
                            raise ValueError('Persistent duplicate signal')
                        if prior:
                            await session.delete(prior)
                            await session.flush()
                        session.add(ProcessedMessage(digest=key, processed_at=now))
                self.risk.remember(signal)
                # Stable client id → broker rejects true duplicates if our process retries after a crash mid-place.
                client_order_id = digest.replace('-', '')[:32]
                return await self._place(OrderRequest(contract=signal.contract, side='BUY', quantity=quantity,
                    limit_price=signal.limit_price, reference_price=signal.limit_price, client_order_id=client_order_id))
            position = self._resolve(signal.contract, getattr(signal, 'symbol', None))
            if signal.action == SignalAction.MOVE_STOP_BREAKEVEN:
                position.stop_price = max(position.stop_price, position.average_price)
                await self.ensure_native_stop(position, replace=True)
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
        stop_id = getattr(position, 'broker_stop_order_id', None)
        if stop_id:
            # If the native stop already fired at the broker, book that fill instead of double-selling.
            try:
                stop_order = await self.broker.get_order(stop_id)
                if stop_order.status == 'FILLED':
                    await self._record_fill(stop_order)
                    if position.contract.key not in self.positions:
                        return stop_order
                    position = self.positions[position.contract.key]
                    quantity = min(quantity, position.quantity)
                else:
                    await self._cancel_native_stop(position)
                    async with self.db.sessions.begin() as session:
                        await self.save_positions(session)
            except Exception:
                await self._cancel_native_stop(position)
                async with self.db.sessions.begin() as session:
                    await self.save_positions(session)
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
