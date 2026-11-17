from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock
import pytest
from fastapi.testclient import TestClient
from src.api.routes import create_app
from src.api.alerts_store import AlertsStore
from src.config import Settings
from src.models.db_models import TradeRow, AlertRow
from src.models.schemas import Order, OrderRequest, Position
from src.brokers.paper import PaperBroker
from test_paper_broker import contract


@pytest.fixture
def dashboard(tmp_path, monkeypatch):
    store = AlertsStore()
    broker = PaperBroker()
    app = create_app(Settings(_env_file=None, api_token='pagination-test-token',
                     database_url=f'sqlite+aiosqlite:///{tmp_path}/page.db'), broker=broker, background=False)
    with TestClient(app) as client:
        client.headers['Authorization'] = 'Bearer pagination-test-token'
        class PersistentSeed:
            def record_received(self, identity, raw, author, channel, dt=None):
                async def save():
                    async with app.state.manager.db.sessions.begin() as session:
                        session.add(AlertRow(id=identity, raw_text=raw, author=author, channel_id=channel,
                            timestamp=dt or datetime.now(timezone.utc), received_at=datetime.now(timezone.utc), status='Processing'))
                client.portal.call(save)
            def record_rejected(self, identity, note):
                client.portal.call(app.state.history.update_alert, identity, 'Rejected', note)
        yield client, app, PersistentSeed(), broker


def test_history_database_pages_and_insert_stability(dashboard):
    client, app, _, _ = dashboard
    now = datetime.now(timezone.utc) - timedelta(seconds=1)
    async def seed():
        async with app.state.manager.db.sessions.begin() as session:
            for i in range(45):
                session.add(TradeRow(id=f'trade-{i:03}', contract_key='SPY', side='SELL', quantity=1,
                                     price=2, pnl=10, fee=0, created_at=now))
    client.portal.call(seed)
    first = client.get('/api/pages/history').json()
    assert len(first['items']) == 20 and first['total'] == 45
    second = client.get('/api/pages/history', params={'offset':20,'snapshot':first['snapshot']}).json()
    assert len(second['items']) == 20
    assert not ({r['id'] for r in first['items']} & {r['id'] for r in second['items']})
    async def insert():
        async with app.state.manager.db.sessions.begin() as session:
            session.add(TradeRow(id='new-trade', contract_key='SPY', side='BUY', quantity=1, price=2, pnl=0, fee=0))
    client.portal.call(insert)
    again = client.get('/api/pages/history', params={'offset':20,'snapshot':first['snapshot']}).json()
    assert again == second
    assert len(client.get('/api/pages/history', params={'offset':40,'snapshot':first['snapshot']}).json()['items']) == 5
    assert client.get('/api/pages/history').json()['total'] == 46
    assert isinstance(client.get('/api/history').json(), list)


def test_alert_filter_before_slice_and_snapshot(dashboard):
    client, _, store, _ = dashboard
    dt = datetime.now(timezone.utc) - timedelta(seconds=1)
    for i in range(45):
        store.record_received(str(i), f'alert-{i}', 'test', 'test-channel', dt)
        if i % 2 == 0: store.record_rejected(str(i), 'Risk declined')
    first = client.get('/api/pages/alerts', params={'status':'Rejected','limit':10}).json()
    assert first['total'] == 23 and len(first['items']) == 10
    snapshot = first['snapshot']
    store.record_received('new', 'late arrival with historical timestamp', 'test', 'test-channel', dt)
    store.record_rejected('new', 'Risk declined')
    following = client.get('/api/pages/alerts', params={'snapshot':snapshot,'offset':20,'limit':10,'status':'Rejected'}).json()
    assert len(following['items']) == 3 and following['total'] == 23
    assert all(r['status'] == 'Rejected' for r in following['items'])
    assert client.get('/api/pages/alerts', params={'snapshot':'not-a-snapshot'}).status_code == 422


def test_orders_snapshot_filters_and_errors(dashboard):
    client, _, _, broker = dashboard
    request = OrderRequest(contract=contract(), side='BUY', quantity=1, limit_price=2, reference_price=2)
    broker.get_orders = AsyncMock(return_value=[Order(id=f'order-{i:03}', request=request,
        status='PARTIAL' if i % 2 else 'FILLED') for i in range(45)])
    for order in broker.get_orders.return_value:
        client.portal.call(client.app.state.history.save_order, order)
    first = client.get('/api/pages/orders').json()
    second = client.get('/api/pages/orders', params={'offset':20,'snapshot':first['snapshot']}).json()
    assert len(first['items']) == len(second['items']) == 20
    assert not ({r['id'] for r in first['items']} & {r['id'] for r in second['items']})
    broker.get_orders.assert_not_awaited()
    working = client.get('/api/pages/orders', params={'status':'Working','snapshot':first['snapshot']}).json()
    assert working['total'] == 22 and all(x['status']=='Working' for x in working['items'])
    assert client.get('/api/pages/orders', params={'snapshot':'expired'}).status_code == 422
    broker.get_orders.side_effect = ValueError('Broker down')
    assert client.get('/api/pages/orders').status_code == 200


def test_positions_empty_and_pages(dashboard):
    client, app, _, _ = dashboard
    assert client.get('/api/pages/positions').json()['total'] == 0
    # Seed read models only: no orders or risk-limit changes.
    for i in range(23):
        c = type(contract()).model_validate(contract().model_dump() | {'strike': str(100+i)})
        app.state.manager.positions[c.key] = Position(contract=c,quantity=1,average_price=2,mark=2,stop_price=1.7)
    assert len(client.get('/api/pages/positions').json()['items']) == 20
    last = client.get('/api/pages/positions',params={'offset':20}).json()
    assert last['total'] == 23 and len(last['items']) == 3
    assert isinstance(client.get('/api/positions').json(),list)


@pytest.mark.parametrize('resource', ['alerts','orders','history','positions'])
@pytest.mark.parametrize('params', [{'limit':0},{'limit':101},{'offset':-1}])
def test_invalid_bounds(dashboard,resource,params):
    assert dashboard[0].get('/api/pages/'+resource, params=params).status_code == 422
