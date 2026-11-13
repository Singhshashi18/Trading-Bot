"""Bounded dashboard reads. Legacy collection endpoints remain unchanged."""
import time
from collections import OrderedDict
from datetime import datetime, timezone
from uuid import uuid4
from fastapi import HTTPException, Query
from sqlalchemy import func, select
from src.api.alerts_store import global_alerts_store
from src.models.db_models import TradeRow


def page(items, total, limit, offset, snapshot=None):
    return {'items': items, 'total': total, 'limit': limit, 'offset': offset, 'snapshot': snapshot}


def anchor(snapshot):
    if snapshot is None:
        return datetime.now(timezone.utc)
    try:
        value = datetime.fromisoformat(snapshot)
        if value.utcoffset() is None:
            raise ValueError()
        return value
    except ValueError:
        raise HTTPException(422, 'Invalid snapshot timestamp') from None


def register_pagination(app, manager, broker, database):
    order_snapshots = OrderedDict()
    alert_snapshots = OrderedDict()

    def retained_snapshot(cache, snapshot, rows=None):
        now = time.monotonic()
        for key in list(cache):
            if now - cache[key][0] > 120:
                del cache[key]
        if snapshot is None:
            snapshot = uuid4().hex
            cache[snapshot] = (now, rows)
            while len(cache) > 32:
                cache.popitem(last=False)
        elif snapshot not in cache:
            raise HTTPException(409, 'Snapshot expired. Refresh to load current records.')
        return snapshot, cache[snapshot][1]

    @app.get('/api/pages/alerts')
    async def alerts(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0),
                     status: str = Query('All', pattern='^(All|Ordered|Rejected|Ignored)$'), snapshot: str | None = None):
        if snapshot is None:
            rows = global_alerts_store.get_all(limit=100)
            rows.sort(key=lambda a: (datetime.fromisoformat(a['timestamp']), a['id']), reverse=True)
            snapshot, rows = retained_snapshot(alert_snapshots, None, rows)
        else:
            snapshot, rows = retained_snapshot(alert_snapshots, snapshot)
        if status != 'All':
            statuses = {'Ordered', 'Filled', 'Applied', 'Processing'} if status == 'Ordered' else {status}
            rows = [a for a in rows if a['status'] in statuses]
        return page(rows[offset:offset + limit], len(rows), limit, offset, snapshot)

    @app.get('/api/pages/history')
    async def history(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0),
                      snapshot: str | None = None):
        before = anchor(snapshot)
        condition = TradeRow.created_at <= before
        async with database.sessions() as session:
            total = await session.scalar(select(func.count()).select_from(TradeRow).where(condition))
            rows = (await session.scalars(select(TradeRow).where(condition)
                    .order_by(TradeRow.created_at.desc(), TradeRow.id.desc()).offset(offset).limit(limit))).all()
        items = [{'id': r.id, 'contract_key': r.contract_key, 'side': r.side, 'quantity': r.quantity,
                  'price': str(r.price), 'pnl': str(r.pnl), 'fee': str(r.fee),
                  'created_at': r.created_at.replace(tzinfo=timezone.utc).isoformat()} for r in rows]
        return page(items, total, limit, offset, before.isoformat())

    @app.get('/api/pages/positions')
    async def positions(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)):
        rows = sorted(manager.positions.values(), key=lambda p: p.contract.key)
        items = [p.model_dump(mode='json') | {'key': p.contract.key, 'unrealized_pnl': str(p.unrealized_pnl)}
                 for p in rows[offset:offset + limit]]
        return page(items, len(rows), limit, offset)

    @app.get('/api/pages/orders')
    async def orders(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0),
                     status: str = Query('ALL', pattern='^(ALL|Working|Filled|Cancelled)$'), snapshot: str | None = None):
        now = time.monotonic()
        for key in list(order_snapshots):
            if now - order_snapshots[key][0] > 120:
                del order_snapshots[key]
        if snapshot is None:
            try:
                orders = await broker.get_orders()
            except Exception:
                raise HTTPException(503, 'Broker orders unavailable') from None
            rows = []
            for order in orders:
                state = str(order.status).upper()
                normalized = ('Working' if state in ('PENDING', 'PARTIAL', 'WORKING', 'NEW') else
                              'Cancelled' if state in ('CANCELLED', 'CANCELED') else state.capitalize())
                c = order.request.contract
                rows.append({'id': order.id, 'time': '—',
                    'contract': f'{c.symbol} {c.strike}{c.contract_type.value[0]} {c.expiry}',
                    'side': order.request.side.capitalize(), 'type': 'Limit', 'quantity': order.request.quantity,
                    'price': str(order.fill_price or order.request.limit_price), 'status': normalized,
                    'note': 'Broker-reported order'})
            rows.sort(key=lambda r: r['id'], reverse=True)
            snapshot = uuid4().hex
            order_snapshots[snapshot] = (now, rows)
            while len(order_snapshots) > 32:
                order_snapshots.popitem(last=False)
        elif snapshot not in order_snapshots:
            raise HTTPException(409, 'Order snapshot expired. Refresh to load current orders.')
        rows = order_snapshots[snapshot][1]
        if status != 'ALL':
            rows = [r for r in rows if r['status'] == status]
        return page(rows[offset:offset + limit], len(rows), limit, offset, snapshot)
