import asyncio
import json
from datetime import datetime, timezone
import pytest
import websockets
from src.api.ingest import IngestionQueue
from src.listeners.discord_bot_listener import DiscordBotListener


@pytest.mark.asyncio
async def test_discord_listener_identify_and_dispatch():
    received_identify = []
    queue = IngestionQueue()
    target_channel = '987654321'

    async def mock_gateway(websocket):
        await websocket.send(json.dumps({'op': 10, 'd': {'heartbeat_interval': 1000}}))
        msg = await websocket.recv()
        received_identify.append(json.loads(msg))
        alert_payload = {
            'op': 0,
            't': 'MESSAGE_CREATE',
            'd': {
                'id': 'msg_001',
                'channel_id': target_channel,
                'content': 'BTO SPY 600C 11/06 @ 2.10',
                'author': {'username': 'LeadAnalyst', 'bot': False},
                'timestamp': datetime.now(timezone.utc).isoformat(),
            },
        }
        await websocket.send(json.dumps(alert_payload))
        await websocket.wait_closed()

    server = await websockets.serve(mock_gateway, '127.0.0.1', 0)
    port = server.sockets[0].getsockname()[1]
    url = f'ws://127.0.0.1:{port}'

    listener = DiscordBotListener(
        token='test-bot-token-xyz',
        channel_id=target_channel,
        ingestion=queue,
        gateway_url=url,
    )

    task = asyncio.create_task(listener.run())
    await asyncio.sleep(0.1)
    listener.stop()
    task.cancel()
    server.close()
    await server.wait_closed()

    assert len(received_identify) == 1
    identify = received_identify[0]
    assert identify['op'] == 2
    assert identify['d']['token'] == 'test-bot-token-xyz'
    assert identify['d']['intents'] == 33280

    alert = queue.get_nowait()
    assert alert.channel_id == target_channel
    assert alert.author == 'LeadAnalyst'
    assert alert.raw_text == 'BTO SPY 600C 11/06 @ 2.10'


@pytest.mark.asyncio
async def test_discord_listener_ignores_bots_and_other_channels():
    queue = IngestionQueue()
    target_channel = '111222333'

    async def mock_gateway(websocket):
        await websocket.send(json.dumps({'op': 10, 'd': {'heartbeat_interval': 2000}}))
        await websocket.recv()
        await websocket.send(json.dumps({
            'op': 0,
            't': 'MESSAGE_CREATE',
            'd': {
                'id': 'bot_001',
                'channel_id': target_channel,
                'content': 'BTO SPY 600C 11/06 @ 2.10',
                'author': {'username': 'TradingBot', 'bot': True},
                'timestamp': datetime.now(timezone.utc).isoformat(),
            },
        }))
        await websocket.send(json.dumps({
            'op': 0,
            't': 'MESSAGE_CREATE',
            'd': {
                'id': 'msg_999',
                'channel_id': 'different_channel_999',
                'content': 'BTO SPY 600C 11/06 @ 2.10',
                'author': {'username': 'LeadAnalyst', 'bot': False},
                'timestamp': datetime.now(timezone.utc).isoformat(),
            },
        }))
        await websocket.wait_closed()

    server = await websockets.serve(mock_gateway, '127.0.0.1', 0)
    port = server.sockets[0].getsockname()[1]
    url = f'ws://127.0.0.1:{port}'

    listener = DiscordBotListener(
        token='test-bot-token-xyz',
        channel_id=target_channel,
        ingestion=queue,
        gateway_url=url,
    )

    task = asyncio.create_task(listener.run())
    await asyncio.sleep(0.1)
    listener.stop()
    task.cancel()
    server.close()
    await server.wait_closed()

    assert queue._queue.empty()
