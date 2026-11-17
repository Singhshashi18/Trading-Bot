"""Protected logical export, empty-target migration, verification and history backfill.
No source rows are updated. Never logs connection strings or private row contents.
"""
import argparse
import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import hashlib
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'discordTradingbot/backend'))
from sqlalchemy import select, func, inspect, text
from sqlalchemy.sql.sqltypes import DateTime, Numeric
from src.database import Database
from src.models.db_models import Base, AuditLog, TradeRow, AlertRow, AlertDedup, OrderRow, ChannelCursor
from src.history import DurableHistory, utc
from src.models.schemas import Order, OrderRequest


def encode(value):
    if isinstance(value, datetime):return utc(value).isoformat()
    if isinstance(value, Decimal):return format(value.normalize(), 'f')
    return value


def canonical(rows):
    return sorted([{k:encode(v) for k,v in row.items()} for row in rows], key=lambda row:json.dumps(row,sort_keys=True))


def digest(rows):
    return hashlib.sha256(json.dumps(canonical(rows), sort_keys=True).encode()).hexdigest()


async def export_data(db):
    tables={}
    async with db.engine.connect() as connection:
        # One read transaction over the application's own tables.
        async with connection.begin():
            for table in Base.metadata.sorted_tables:
                exists=await connection.run_sync(lambda conn:inspect(conn).has_table(table.name))
                if exists:
                    rows=(await connection.execute(select(table))).mappings().all()
                    tables[table.name]=canonical(rows)
    return {'format':1,'captured_at':datetime.now(timezone.utc).isoformat(),'tables':tables,
            'hashes':{name:digest(rows) for name,rows in tables.items()}}


def decode(table, row):
    result=dict(row)
    for column in table.columns:
        value=result.get(column.name)
        if value is None:continue
        if isinstance(column.type, DateTime):result[column.name]=datetime.fromisoformat(value)
        elif isinstance(column.type, Numeric):result[column.name]=Decimal(value)
    return result


async def import_data(backup, db):
    if backup.get('format')!=1:raise ValueError('Unsupported backup format')
    for name,rows in backup['tables'].items():
        if digest(rows)!=backup['hashes'][name]:raise ValueError('Backup integrity check failed')
    await db.initialize()
    async with db.engine.begin() as connection:
        for table in Base.metadata.sorted_tables:
            if table.name=='schema_revisions':continue
            count=await connection.scalar(select(func.count()).select_from(table))
            if count:raise ValueError('Destination is not empty; refusing overwrite or duplicate import')
        for name,rows in backup['tables'].items():
            if name=='schema_revisions':continue
            table=Base.metadata.tables[name]
            if rows:await connection.execute(table.insert(),[decode(table,row) for row in rows])
        if db.engine.dialect.name=='postgresql':
            await connection.execute(text("SELECT setval(pg_get_serial_sequence('audit_logs','id'), COALESCE((SELECT MAX(id) FROM audit_logs),1), EXISTS(SELECT 1 FROM audit_logs))"))
    await verify_data(backup,db)


async def verify_data(backup,db):
    actual=await export_data(db)
    results={}
    for name,rows in backup['tables'].items():
        if name=='schema_revisions':continue
        target=actual['tables'][name]
        same=digest(target)==backup['hashes'][name]
        results[name]={'source':len(rows),'target':len(target),'matching':same}
        if not same:raise ValueError(f'Migration verification failed for {name}')
    return results


async def backfill(db, volatile_alerts=(), channels=(), captured_at=None):
    history=DurableHistory(db)
    async with db.sessions() as session:
        audit=(await session.scalars(select(AuditLog).order_by(AuditLog.id))).all()
        fills=(await session.scalars(select(TradeRow))).all()
    requests={};count=0
    for row in audit:
        if row.event=='ORDER_INTENT':
            request=OrderRequest.model_validate_json(row.detail);requests[request.client_order_id]=(request,utc(row.created_at))
        elif row.event=='ORDER_ACK':
            ack=json.loads(row.detail);matched=requests.get(ack.get('client_order_id',ack['id']))
            if not matched:continue
            request,created=matched
            found=[f for f in fills if f.id.rsplit(':',1)[0]==ack['id']]
            quantity=sum(f.quantity for f in found)
            price=sum((Decimal(f.price)*f.quantity for f in found),Decimal(0))/quantity if quantity else None
            order=Order(id=ack['id'],request=request,status=ack['status'],filled_quantity=quantity,
                        fill_price=price,fee=sum((Decimal(f.fee) for f in found),Decimal(0)))
            await history.save_order(order,created);count+=1
    async with db.sessions.begin() as session:
        for item in volatile_alerts:
            if await session.get(AlertRow,item['id']):continue
            state=item.get('status','Review required')
            if state in ('Queued','Processing','Parsed','Ordered'):state='Review required'
            ts=utc(datetime.fromisoformat(item['timestamp']))
            session.add(AlertRow(id=item['id'],channel_id=item.get('channel_id','unknown'),author=item.get('author','unknown'),
                raw_text=item['raw_text'],timestamp=ts,received_at=ts,status=state,
                understood_as=item.get('understood_as','Imported prior record'),note=item.get('note','Imported history; not replayed')))
            content=json.dumps(['discord',item.get('channel_id','unknown'),item.get('author','unknown'),item['raw_text']],ensure_ascii=False)
            key=hashlib.sha256(content.encode()).hexdigest()
            if not await session.get(AlertDedup,key):session.add(AlertDedup(digest=key,processed_at=datetime.now(timezone.utc)))
        # Seed a short overlap at cutover, while automation is PAUSED. Later restarts use exact IDs.
        if captured_at:
            stamp=utc(datetime.fromisoformat(captured_at))-timedelta(seconds=30)
            snowflake=str(max(0,(int(stamp.timestamp()*1000)-1420070400000)<<22))
            for channel in channels:
                if not await session.get(ChannelCursor,channel):session.add(ChannelCursor(channel_id=channel,message_id=snowflake))
    return {'ack_records_backfilled':count,'volatile_alerts_imported':len(volatile_alerts)}


async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['export','import','verify','backfill'])
    parser.add_argument('--backup',type=Path,required=True)
    parser.add_argument('--url-env',default='DATABASE_URL')
    args=parser.parse_args()
    db=Database(os.environ[args.url_env])
    try:
        if args.action=='export':
            data=await export_data(db)
            args.backup.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
            with open(args.backup, 'x', opener=lambda p,flags:os.open(p,flags,0o600)) as f:json.dump(data,f)
            print('Protected backup saved; counts:',{k:len(v) for k,v in data['tables'].items()})
        else:
            data=json.loads(args.backup.read_text())
            if args.action=='import':await import_data(data,db);print('Import and row/hash verification passed')
            elif args.action=='verify':print(json.dumps(await verify_data(data,db),indent=2))
            else:print(await backfill(db,data.get('volatile_alerts',[]),data.get('channels',[]),data.get('captured_at')))
    finally:await db.close()
if __name__=='__main__':asyncio.run(main())
