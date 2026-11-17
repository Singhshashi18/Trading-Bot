"""Bounded dashboard reads. Legacy collection endpoints remain unchanged."""
from datetime import datetime, timezone
from fastapi import HTTPException, Query
from sqlalchemy import func, select
from src.models.db_models import TradeRow, AlertRow, OrderRow
from src.history import alert_dict, order_dict, utc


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
    @app.get('/api/pages/alerts')
    async def alerts(limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0),
                     status: str = Query('All', pattern='^(All|Ordered|Rejected|Ignored)$'), snapshot: str | None = None):
        before = anchor(snapshot)
        conditions = [AlertRow.received_at <= before]
        if status != 'All':
            states = ['Ordered', 'Filled', 'Applied', 'Processing', 'Parsed', 'Queued'] if status == 'Ordered' else [status]
            conditions.append(AlertRow.status.in_(states))
        async with database.sessions() as session:
            total = await session.scalar(select(func.count()).select_from(AlertRow).where(*conditions))
            rows = (await session.scalars(select(AlertRow).where(*conditions).order_by(AlertRow.received_at.desc(), AlertRow.id.desc())
                    .offset(offset).limit(limit))).all()
            return page([alert_dict(r) for r in rows], total, limit, offset, before.isoformat())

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
                  'created_at': utc(r.created_at).isoformat()} for r in rows]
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
        before = anchor(snapshot)
        conditions = [OrderRow.created_at <= before]
        if status != 'ALL':
            conditions.append(OrderRow.status.in_(['PENDING', 'PARTIAL'] if status == 'Working' else [status.upper()]))
        async with database.sessions() as session:
            total = await session.scalar(select(func.count()).select_from(OrderRow).where(*conditions))
            rows = (await session.scalars(select(OrderRow).where(*conditions).order_by(OrderRow.created_at.desc(), OrderRow.id.desc())
                    .offset(offset).limit(limit))).all()
            return page([order_dict(r) for r in rows], total, limit, offset, before.isoformat())
