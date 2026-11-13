import asyncio
import pytest
from unittest.mock import AsyncMock, patch
from src.listeners.native_discord_listener import NativeDiscordListener
from src.api.ingest import Alert


class DummyIngest:
    def __init__(self):
        self.alerts = []

    def submit(self, alert: Alert):
        self.alerts.append(alert)


@pytest.mark.asyncio
async def test_native_discord_listener_sync_and_poll():
    ingest = DummyIngest()
    listener = NativeDiscordListener('test_user_tok', '123456789', ingest, interval_seconds=2)
    mock_msgs = [
        {'id': '101', 'content': 'in NVDA 11/6 185C @ 2.80', 'timestamp': '2026-11-04T08:00:00+00:00', 'author': {'username': 'atul'}},
        {'id': '102', 'content': 'trimming NVDA @ 15%', 'timestamp': '2026-11-04T08:01:00+00:00', 'author': {'username': 'atul'}},
    ]

    with patch.object(listener, '_fetch_messages', new_callable=AsyncMock) as mock_fetch:
        mock_fetch.return_value = mock_msgs
        mock_client = AsyncMock()
        await listener._sync_watermark(mock_client)
        assert listener.last_message_id == '102'

        new_msgs = [
            {'id': '103', 'content': 'all out of NVDA', 'timestamp': '2026-11-04T08:05:00+00:00', 'author': {'username': 'atul'}}
        ]
        mock_fetch.return_value = new_msgs
        await listener._poll_once(mock_client)
        assert listener.last_message_id == '103'
        assert any(a.raw_text == 'all out of NVDA' for a in ingest.alerts)

