"""Database-backed inbox, history and listener checkpoints. No RAM retention limit."""
import asyncio
from contextvars import ContextVar
import hashlib
import json
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException
from sqlalchemy import select, func, update
from sqlalchemy.exc import IntegrityError
from src.models.db_models import AlertRow, AlertDedup, ChannelCursor, OrderRow
from src.models.schemas import Order


current_alert_id = ContextVar('current_alert_id', default=None)


def utc(value):
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def alert_dict(row):
    return {'id': row.id, 'time': utc(row.timestamp).strftime('%H:%M'), 'timestamp': utc(row.timestamp).isoformat(),
            'received_at': utc(row.received_at).isoformat(), 'channel_id': row.channel_id, 'author': row.author,
            'raw_text': row.raw_text, 'understood_as': row.understood_as, 'note': row.note, 'status': row.status}


def order_dict(row):
    order = Order.model_validate_json(row.payload)
    c = order.request.contract
    status = 'Working' if order.status in ('PENDING', 'PARTIAL') else order.status.capitalize()
    order_type = getattr(order.request, 'order_type', 'LIMIT') or 'LIMIT'
    display_type = 'Stop' if order_type == 'STOP_LOSS' else 'Limit'
    price = order.fill_price
    if price is None and order_type == 'STOP_LOSS' and getattr(order.request, 'stop_price', None) is not None:
        price = order.request.stop_price
    if price is None:
        price = order.request.limit_price
    return {'id': order.id, 'time': utc(row.created_at).strftime('%H:%M'), 'created_at': utc(row.created_at).isoformat(),
            'contract': f'{c.symbol} {c.strike}{c.contract_type.value[0]} {c.expiry}',
            'side': order.request.side.capitalize(), 'type': display_type, 'quantity': order.request.quantity,
            'price': str(price), 'status': status,
            'note': 'Persisted broker order history'}


class DurableHistory:
    def __init__(self, database):
        self.db = database
        self._submit_lock = asyncio.Lock()

    async def submit(self, alert):
        now = datetime.now(timezone.utc)
        content = json.dumps([alert.source, alert.channel_id, alert.author, alert.raw_text], ensure_ascii=False)
        digest = hashlib.sha256(content.encode()).hexdigest()
        identity = hashlib.sha256((content + utc(alert.timestamp).isoformat()).encode()).hexdigest()
        async with self._submit_lock:
            try:
                async with self.db.sessions.begin() as session:
                    if self.db.engine.dialect.name == 'postgresql':
                        from sqlalchemy.dialects.postgresql import insert
                    else:
                        from sqlalchemy.dialects.sqlite import insert
                    await session.execute(insert(AlertDedup).values(digest=digest,
                        processed_at=datetime(1970, 1, 1, tzinfo=timezone.utc)).on_conflict_do_nothing(index_elements=['digest']))
                    prior = await session.scalar(select(AlertDedup).where(AlertDedup.digest == digest).with_for_update())
                    if utc(prior.processed_at) > now - timedelta(seconds=300) or await session.get(AlertRow, identity):
                        raise HTTPException(409, 'Duplicate alert already persisted')
                    pending = await session.scalar(select(func.count()).select_from(AlertRow).where(AlertRow.status == 'Queued'))
                    if pending >= 1000:
                        raise HTTPException(503, 'Durable inbox is full; retry later')
                    prior.processed_at = now
                    session.add(AlertRow(id=identity, channel_id=alert.channel_id, author=alert.author,
                        raw_text=alert.raw_text, timestamp=utc(alert.timestamp), received_at=now, status='Queued',
                        note='Durably queued', understood_as='Pending analysis'))
            except IntegrityError:
                raise HTTPException(409, 'Duplicate alert already persisted') from None
        return identity

    async def next(self):
        from src.api.ingest import Alert
        async with self.db.sessions.begin() as session:
            row = await session.scalar(select(AlertRow).where(AlertRow.status == 'Queued')
                    .order_by(AlertRow.received_at, AlertRow.id).with_for_update(skip_locked=True).limit(1))
            if row is None:
                return None
            row.status = 'Processing'
            row.note = 'Parsing alert; no execution confirmation yet'
            return row.id, Alert(source='discord', channel_id=row.channel_id, author=row.author,
                                 raw_text=row.raw_text, timestamp=utc(row.timestamp))

    async def interrupt_unfinished(self):
        async with self.db.sessions.begin() as session:
            await session.execute(update(AlertRow).where(AlertRow.status.in_(['Processing', 'Parsed']))
                .values(status='Review required', note='Processing interrupted by restart; inspect orders before retrying. Not automatically replayed.'))

    async def update_alert(self, identity, status, note, understood_as=None):
        async with self.db.sessions.begin() as session:
            row = await session.get(AlertRow, identity)
            if row is None:
                raise ValueError('Alert record missing')
            row.status, row.note = status, note
            if understood_as is not None:
                row.understood_as = understood_as
            await session.flush()
            return alert_dict(row)

    async def list_alerts(self, limit=50):
        async with self.db.sessions() as session:
            rows = (await session.scalars(select(AlertRow).order_by(AlertRow.received_at.desc(), AlertRow.id.desc()).limit(limit))).all()
            return [alert_dict(r) for r in rows]

    async def save_order(self, order, created_at=None, source_alert_id=None):
        async with self.db.sessions.begin() as session:
            row = await session.get(OrderRow, order.id)
            now = datetime.now(timezone.utc)
            if row is None:
                row = OrderRow(id=order.id, created_at=created_at or now)
                session.add(row)
            source = source_alert_id or current_alert_id.get()
            if source:
                row.source_alert_id = source
            row.payload, row.status, row.updated_at = order.model_dump_json(), order.status, now
            if row.source_alert_id:
                alert = await session.get(AlertRow, row.source_alert_id)
                if alert and order.status in ('PENDING', 'PARTIAL', 'FILLED', 'CANCELLED', 'REJECTED'):
                    alert.status = 'Filled' if order.status == 'FILLED' else 'Ordered' if order.status in ('PENDING', 'PARTIAL') else 'Rejected'
                    alert.note = f'Broker status: {order.status}' 

    async def order_status(self, order_id, status):
        async with self.db.sessions.begin() as session:
            row = await session.get(OrderRow, order_id)
            if row:
                order = Order.model_validate_json(row.payload)
                order.status = status
                row.status, row.payload, row.updated_at = status, order.model_dump_json(), datetime.now(timezone.utc)
                if row.source_alert_id:
                    alert = await session.get(AlertRow, row.source_alert_id)
                    if alert:
                        alert.status = 'Filled' if status == 'FILLED' else 'Ordered' if status in ('PENDING', 'PARTIAL') else 'Rejected'
                        alert.note = f'Broker status: {status}' 

    async def cursor(self, channel_id):
        async with self.db.sessions() as session:
            row = await session.get(ChannelCursor, channel_id)
            return row.message_id if row else None

    async def save_cursor(self, channel_id, message_id):
        async with self.db.sessions.begin() as session:
            row = await session.get(ChannelCursor, channel_id)
            if row is None:
                session.add(ChannelCursor(channel_id=channel_id, message_id=message_id))
            else:
                row.message_id = message_id
