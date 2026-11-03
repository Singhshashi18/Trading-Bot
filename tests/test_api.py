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
