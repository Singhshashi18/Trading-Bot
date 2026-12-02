import asyncio
from datetime import datetime, timezone
from decimal import Decimal
import os
from pathlib import Path
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.engine import make_url
from sqlalchemy import select
from src.api.routes import create_app
from src.api.ingest import Alert
from src.config import Settings
from src.database import Database
from src.history import DurableHistory
from src.models.db_models import Base, TradeRow, AuditLog, AlertRow
from src.models.schemas import Order, OrderRequest
from test_paper_broker import contract


@pytest.fixture(params=['sqlite','postgres'])
def durable_url(request,tmp_path):
    if request.param=='sqlite':return f'sqlite+aiosqlite:///{tmp_path}/durable.db'
    url=os.environ.get('POSTGRES_TEST_URL')
    if not url:pytest.skip('POSTGRES_TEST_URL not set; PostgreSQL is a separate required integration gate')
    if make_url(url).database!='deshann_trading_test':raise ValueError('Refusing to clear any database except deshann_trading_test')
    async def clear():
        db=Database(url)
        async with db.engine.begin() as c:await c.run_sync(Base.metadata.drop_all)
        await db.close()
    asyncio.run(clear())
    return url


def settings(url):
    return Settings(_env_file=None,api_token='durable-history-test-token',database_url=url,pause_on_start=True)


def test_accepted_alert_and_status_survive_restart(durable_url):
    alert={'source':'discord','channel_id':'test','author':'tester','raw_text':'BUY SPY 600C 2027-12-17 @ 2',
           'timestamp':datetime.now(timezone.utc).isoformat()}
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        expected='postgresql' if durable_url.startswith('postgresql') else 'sqlite'
        assert c.get('/api/status').json()['database_backend']==expected
        r=c.post('/api/ingest/alert',json=alert);assert r.status_code==202;identity=r.json()['alert_id']
        assert c.get('/api/pages/alerts').json()['items'][0]['status']=='Queued'
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        assert c.get('/api/pages/alerts').json()['items'][0]['id']==identity
        assert c.post('/api/ingest/alert',json=alert).status_code==409
        c.portal.call(c.app.state.history.update_alert,identity,'Rejected','Test risk rejection')
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        rows=c.get('/api/pages/alerts').json()
        assert rows['total']==1 and rows['items'][0]['note']=='Test risk rejection'


def test_interrupted_processing_is_not_replayed(durable_url):
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        async def start():
            history=c.app.state.history
            await history.submit(Alert(source='discord',channel_id='test',author='test',raw_text='test queued',timestamp=datetime.now(timezone.utc)))
            return await history.next()
        identity,_=c.portal.call(start)
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        assert c.get('/api/pages/alerts').json()['items'][0]['status']=='Review required'
        assert c.portal.call(c.app.state.history.next) is None


def test_order_and_cursor_survive_restart_without_broker_orders(durable_url):
    request=OrderRequest(contract=contract(),side='BUY',quantity=2,limit_price=2,reference_price=2)
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        c.portal.call(c.app.state.history.save_order,Order(id='durable-order',request=request,status='FILLED',filled_quantity=2,fill_price=2))
        c.portal.call(c.app.state.history.save_cursor,'channel-test','123456')
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        assert c.get('/api/pages/orders').json()['items'][0]['status']=='Filled'
        assert c.portal.call(c.app.state.history.cursor,'channel-test')=='123456'
        c.portal.call(c.app.state.history.order_status,'durable-order','CANCELLED')
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        assert c.get('/api/pages/orders',params={'status':'Cancelled'}).json()['total']==1


def test_migration_is_exact_and_refuses_overwrite(durable_url,tmp_path):
    from scripts.migrate_database import export_data,import_data,verify_data,backfill
    source_url=f'sqlite+aiosqlite:///{tmp_path}/source.db'
    async def run():
        source=Database(source_url);await source.initialize()
        async with source.sessions.begin() as s:
            s.add(TradeRow(id='original:2',contract_key='SPY:sample',side='BUY',quantity=2,price=Decimal('1.234567'),fee=Decimal('.03'),pnl=Decimal('-.03')))
            s.add(AuditLog(id=99,event='MANUAL_PAUSE',detail='True'))
        backup=await export_data(source);await source.close()
        target=Database(durable_url)
        await import_data(backup,target)
        result=await verify_data(backup,target)
        assert result['trades']=={'source':1,'target':1,'matching':True}
        async with target.sessions.begin() as s:s.add(AuditLog(event='AFTER_IMPORT',detail='test'))
        async with target.sessions() as s:
            rows=(await s.scalars(select(AuditLog).where(AuditLog.event=='AFTER_IMPORT'))).all();assert rows[0].id>99
        with pytest.raises(ValueError,match='not empty'):await import_data(backup,target)
        await target.close()
    asyncio.run(run())


def test_manual_pause_persists(durable_url):
    # Turn off default startup-pause to prove the stored manual pause is restored.
    config=settings(durable_url);config.pause_on_start=False
    with TestClient(create_app(config,background=False)) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        assert c.post('/api/control/pause',json={'paused':True}).status_code==200
    with TestClient(create_app(config,background=False)) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        assert c.get('/api/status').json()['state']=='PAUSED'


def test_all_alerts_retained_beyond_old_ram_limit(durable_url):
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        async def seed():
            async with c.app.state.manager.db.sessions.begin() as s:
                for i in range(125):s.add(AlertRow(id=f'persisted-{i:03}',channel_id='test',author='test',raw_text=f'alert-{i}',timestamp=datetime.now(timezone.utc),status='Ignored'))
        c.portal.call(seed)
        c.headers['Authorization']='Bearer durable-history-test-token'
        last=c.get('/api/pages/alerts',params={'limit':20,'offset':120}).json()
        assert last['total']==125 and len(last['items'])==5


def test_linked_order_and_alert_status_survive_restart(durable_url):
    request=OrderRequest(contract=contract(),side='BUY',quantity=2,limit_price=2,reference_price=2)
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        async def create():
            identity=await c.app.state.history.submit(Alert(source='discord',channel_id='test',author='analyst',raw_text='distinct pending order',timestamp=datetime.now(timezone.utc)))
            await c.app.state.history.next()
            await c.app.state.history.save_order(Order(id='linked-pending',request=request,status='PENDING'),source_alert_id=identity)
            return identity
        identity=c.portal.call(create)
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        assert c.get('/api/pages/alerts').json()['items'][0]['status']=='Ordered'
        c.portal.call(c.app.state.history.save_order,Order(id='linked-pending',request=request,status='FILLED',filled_quantity=2,fill_price=2))
    with TestClient(create_app(settings(durable_url),background=False)) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        assert c.get('/api/pages/alerts').json()['items'][0]['id']==identity
        assert c.get('/api/pages/alerts').json()['items'][0]['status']=='Filled'
        assert c.get('/api/pages/orders').json()['items'][0]['status']=='Filled'


def test_discord_cursor_never_advances_when_database_write_fails():
    from unittest.mock import AsyncMock
    from src.listeners.native_discord_listener import NativeDiscordListener
    class UnavailableInbox:
        async def submit(self, alert):raise ConnectionError('simulated DB outage')
    class Checkpoints:
        async def save_cursor(self, channel_id, message_id):raise AssertionError('must not advance')
    async def run():
        listener=NativeDiscordListener('dummy','channel',UnavailableInbox(),checkpoint_store=Checkpoints())
        listener.last_message_id='100'
        listener._fetch_messages=AsyncMock(return_value=[{'id':'101','content':'synthetic alert',
            'timestamp':datetime.now(timezone.utc).isoformat(),'author':{'username':'analyst'}}])
        await listener._poll_once(None)
        assert listener.last_message_id=='100'
    asyncio.run(run())


def test_empty_discord_channel_gets_a_persistent_baseline():
    from unittest.mock import AsyncMock
    from src.listeners.native_discord_listener import NativeDiscordListener
    class Checkpoints:
        async def cursor(self, channel_id):return None
        async def save_cursor(self, channel_id, message_id):self.saved=(channel_id,message_id)
    async def run():
        checkpoint=Checkpoints();listener=NativeDiscordListener('dummy','channel',None,checkpoint_store=checkpoint)
        listener._fetch_messages=AsyncMock(return_value=[])
        await listener._sync_watermark(None)
        assert checkpoint.saved==('channel','0') and listener.last_message_id=='0'
    asyncio.run(run())


def test_discord_backlog_is_drained_oldest_first_without_cursor_gaps():
    from unittest.mock import AsyncMock
    from src.listeners.native_discord_listener import NativeDiscordListener
    class Inbox:
        def __init__(self):self.alerts=[]
        async def submit(self, alert):self.alerts.append(alert.raw_text)
    class Checkpoints:
        def __init__(self):self.saved=[]
        async def save_cursor(self, channel_id, message_id):self.saved.append(message_id)
    now=datetime.now(timezone.utc).isoformat()
    def msg(i):return {'id':str(i),'content':f'alert-{i}','timestamp':now,'author':{'username':'analyst'}}
    async def run():
        inbox=Inbox();checkpoints=Checkpoints();listener=NativeDiscordListener('dummy','channel',inbox,checkpoint_store=checkpoints)
        listener.last_message_id='50'
        listener._fetch_messages=AsyncMock(side_effect=[list(reversed([msg(i) for i in range(101,201)])),
                                                       list(reversed([msg(i) for i in range(51,101)]))])
        await listener._poll_once(None)
        assert inbox.alerts==[f'alert-{i}' for i in range(51,201)]
        assert checkpoints.saved[-1]=='200'
    asyncio.run(run())


def test_reconciliation_does_not_cancel_manual_pause(tmp_path):
    from src.execution.reconciler import Reconciler
    from src.risk.risk_manager import BotState
    app=create_app(settings(f'sqlite+aiosqlite:///{tmp_path}/reconcile.db'),background=False)
    with TestClient(app) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        assert c.post('/api/control/pause',json={'paused':True}).json()['state']=='PAUSED'
        async def reconcile():
            app.state.manager.risk.state=BotState.RECONCILIATION_REQUIRED
            await Reconciler(app.state.manager).once()
            return app.state.manager.risk.state
        assert c.portal.call(reconcile)==BotState.PAUSED


def test_uncertain_execution_is_visible_and_never_replayed(tmp_path):
    import time
    from src.risk.risk_manager import BotState
    config=settings(f'sqlite+aiosqlite:///{tmp_path}/uncertain.db')
    app=create_app(config,background=True)
    with TestClient(app) as c:
        async def uncertain(signal):
            app.state.manager.risk.state=BotState.RECONCILIATION_REQUIRED
            raise ValueError('Broker outcome uncertain')
        app.state.manager.handle=uncertain
        c.headers['Authorization']='Bearer durable-history-test-token'
        alert={'source':'discord','channel_id':'test','author':'test',
               'raw_text':'BUY SPY 600C 2027-12-17 @ 2.00','timestamp':datetime.now(timezone.utc).isoformat()}
        assert c.post('/api/ingest/alert',json=alert).status_code==202
        until=time.monotonic()+20
        while time.monotonic()<until:
            rows=c.get('/api/pages/alerts').json()['items']
            if rows and rows[0]['status']=='Review required':break
            time.sleep(.05)
        assert rows[0]['status']=='Review required'
    with TestClient(create_app(config,background=False)) as c:
        c.headers['Authorization']='Bearer durable-history-test-token'
        assert c.get('/api/pages/alerts').json()['items'][0]['status']=='Review required'
        assert c.portal.call(c.app.state.history.next) is None
