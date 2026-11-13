from datetime import datetime, timezone
from fastapi.testclient import TestClient
from src.api.routes import create_app
from src.config import Settings
from test_paper_broker import contract

TOKEN = 'test-api-token-1234567890'


def app(tmp_path, background=False):
    return create_app(Settings(api_token=TOKEN, database_url=f'sqlite+aiosqlite:///{tmp_path}/test.db', _env_file=None), background=background)


def test_auth_controls_and_config(tmp_path):
    with TestClient(app(tmp_path)) as client:
        assert client.get('/api/status').status_code == 401
        client.headers['Authorization'] = 'Bearer ' + TOKEN
        assert client.get('/api/status').json()['balance'] == '25000'
        assert client.get('/api/positions').json() == []
        assert client.get('/api/trades').json() == []
        assert client.post('/api/control/pause', json={'paused': True}).json()['state'] == 'PAUSED'
        assert client.post('/api/control/pause', json={'paused': False}).json()['state'] == 'RUNNING'
        config = {'max_position': 4000, 'stop_loss': .1, 'daily_loss_limit': 900, 'max_positions': 3}
        assert client.put('/api/config', json=config).status_code == 200
        assert client.put('/api/config', json=config | {'max_position': 5001}).status_code == 422
        assert client.post('/api/control/kill-switch', json={'confirm': 'no'}).status_code == 422
        assert client.post('/api/control/kill-switch', json={'confirm': 'LIQUIDATE'}).json()['complete']
        assert client.post('/api/control/pause', json={'paused': False}).status_code == 409
    with TestClient(app(tmp_path)) as client:
        client.headers['Authorization'] = 'Bearer ' + TOKEN
        assert client.get('/api/status').json()['state'] == 'EMERGENCY_STOP'
        assert client.get('/api/config').json()['max_position'] == '4000'


def test_authenticated_websocket(tmp_path):
    with TestClient(app(tmp_path)) as client:
        with client.websocket_connect('/api/ws', subprotocols=['trading-v1', 'auth.' + TOKEN]) as ws:
            import asyncio
            client.portal.call(client.app.state.events.publish, 'ALERT_RECEIVED', {'raw_text': 'test'})
            assert ws.receive_json()['event'] == 'ALERT_RECEIVED'


def test_http_alert_to_fill_and_emergency_exit(tmp_path):
    import time
    c = contract()
    with TestClient(app(tmp_path, background=True)) as client:
        client.headers['Authorization'] = 'Bearer ' + TOKEN
        assert client.post('/api/paper/quotes', json={'contract': c.model_dump(mode='json'), 'bid': '1.95', 'ask': '2'}).status_code == 200
        response = client.post('/api/ingest/alert', json={'source': 'discord', 'channel_id': 'test', 'author': 'analyst',
            'raw_text': f'BUY SPY 600C {c.expiry} @ 2.00', 'timestamp': datetime.now(timezone.utc).isoformat()})
        assert response.status_code == 202
        deadline = time.monotonic() + 5
        positions = []
        while time.monotonic() < deadline:
            positions = client.get('/api/positions').json()
            if positions:
                break
            time.sleep(.02)
        assert positions and positions[0]['quantity'] == 25
        result = client.post('/api/control/kill-switch', json={'confirm': 'LIQUIDATE'}).json()
        assert result['complete']
        assert client.get('/api/positions').json() == []
        assert len(client.get('/api/trades').json()) == 2
        events = client.get('/api/events').json()
        assert any(event['event'] == 'ALERT_PARSED' for event in events)
