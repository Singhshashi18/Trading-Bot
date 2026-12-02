import time
from datetime import datetime, timezone
import httpx
from fastapi.testclient import TestClient
from src.api.routes import create_app
from src.config import Settings
from src.listeners.native_discord_listener import NativeDiscordListener


def test_listener_to_dashboard_while_startup_paused(tmp_path):
    settings = Settings(_env_file=None, api_token='isolated-capture-test-token', pause_on_start=True,
                        database_url=f'sqlite+aiosqlite:///{tmp_path}/capture.db')
    app = create_app(settings)
    with TestClient(app) as client:
        client.headers['Authorization'] = 'Bearer isolated-capture-test-token'
        assert client.get('/api/status').json()['state'] == 'PAUSED'
        payload = [{'id': '200', 'content': 'BUY SPY 600C 2027-12-17 @ 2.00',
                    'timestamp': datetime.now(timezone.utc).isoformat(),
                    'author': {'username': 'test-analyst'}}]
        listener = NativeDiscordListener('dummy', '123', app.state.ingestion)
        async def deliver():
            async with httpx.AsyncClient(transport=httpx.MockTransport(lambda req: httpx.Response(200, json=payload))) as discord:
                await listener._poll_once(discord)
        client.portal.call(deliver)
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            rows = client.get('/api/pages/alerts').json()['items']
            if any(row['channel_id'] == '123' and row['status'] in ('Rejected','Filled') for row in rows):
                break
            time.sleep(.02)
        assert any(row['channel_id'] == '123' for row in rows)
        assert listener.last_message_id == '200'
        assert client.get('/api/positions').json() == []
        assert client.get('/api/trades').json() == []
        assert client.get('/api/status').json()['state'] == 'PAUSED'


def test_restart_does_not_replay_historical_messages():
    import asyncio
    from unittest.mock import AsyncMock
    from src.api.ingest import IngestionQueue
    queue = IngestionQueue()
    listener = NativeDiscordListener('dummy', '123', queue)
    listener._fetch_messages = AsyncMock(return_value=[{'id': '100', 'content': 'BUY SPY 600C 2027-12-17 @ 2',
                    'timestamp': datetime.now(timezone.utc).isoformat(), 'author': {'username':'test'}}])
    asyncio.run(listener._sync_watermark(None))
    assert listener.last_message_id == '100'
    from queue import Empty
    import pytest
    with pytest.raises(Empty):
        queue.get_nowait()


def test_all_configured_channels_start_independent_listeners(tmp_path, monkeypatch):
    import asyncio
    from unittest.mock import patch
    started = []
    async def observe(self):
        started.append(self.channel_id)
        await asyncio.Event().wait()
    with patch.object(NativeDiscordListener, 'run', observe):
        settings = Settings(_env_file=None, api_token='isolated-multichannel-token', pause_on_start=True,
                            discord_user_token='dummy-token', discord_alert_channel_id='111,222,333,111',
                            database_url=f'sqlite+aiosqlite:///{tmp_path}/channels.db')
        with TestClient(create_app(settings)) as client:
            client.headers['Authorization'] = 'Bearer isolated-multichannel-token'
            assert client.get('/api/status').json()['state'] == 'PAUSED'
            assert set(started) == {'111', '222', '333'}
            assert len(started) == 3
