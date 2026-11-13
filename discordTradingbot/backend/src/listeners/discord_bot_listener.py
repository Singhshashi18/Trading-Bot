import asyncio
import json
import logging
from datetime import datetime, timezone
import websockets
from src.api.ingest import Alert

logger = logging.getLogger(__name__)


class DiscordBotListener:
    def __init__(self, token: str, channel_id: str, ingestion, gateway_url: str = 'wss://gateway.discord.gg/?v=10&encoding=json'):
        self.token = token
        self.channel_id = str(channel_id).strip()
        self.ingestion = ingestion
        self.gateway_url = gateway_url
        self._running = False
        self._ws = None

    async def run(self):
        self._running = True
        backoff = 1
        while self._running:
            try:
                logger.info("Opening WebSocket connection to Discord Gateway v10...")
                async with websockets.connect(self.gateway_url) as ws:
                    self._ws = ws
                    backoff = 1
                    heartbeat_task = None
                    try:
                        async for message in ws:
                            data = json.loads(message)
                            op = data.get('op')
                            if op == 10:
                                interval = data['d']['heartbeat_interval'] / 1000.0
                                heartbeat_task = asyncio.create_task(self._heartbeat_loop(ws, interval))
                                await self._identify(ws)
                            elif op == 0:
                                await self._handle_dispatch(data.get('t'), data.get('d', {}))
                            elif op in (7, 9):
                                break
                    finally:
                        if heartbeat_task:
                            heartbeat_task.cancel()
            except asyncio.CancelledError:
                break
            except Exception as exc:
                if not self._running:
                    break
                logger.warning(f"Discord gateway disconnected: {exc}. Retrying in {backoff}s...")
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, 30)

    async def _heartbeat_loop(self, ws, interval: float):
        try:
            while self._running:
                await asyncio.sleep(interval)
                await ws.send(json.dumps({'op': 1, 'd': None}))
        except (asyncio.CancelledError, Exception):
            pass

    async def _identify(self, ws):
        payload = {
            'op': 2,
            'd': {
                'token': self.token,
                'intents': 33280,
                'properties': {
                    'os': 'linux',
                    'browser': 'deshann-trading-desk',
                    'device': 'deshann-trading-desk',
                },
            },
        }
        await ws.send(json.dumps(payload))

    async def _handle_dispatch(self, event_type: str, data: dict):
        if event_type == 'READY':
            bot_user = data.get('user', {}).get('username', 'Bot')
            guilds = len(data.get('guilds', []))
            print(f"\n[DISCORD BOT ONLINE] Logged in as: {bot_user} | Connected to {guilds} server(s)\n", flush=True)
            return
        if event_type != 'MESSAGE_CREATE':
            return
        if data.get('author', {}).get('bot'):
            return
        msg_channel = str(data.get('channel_id', ''))
        target_ids = [c.strip() for c in self.channel_id.split(',') if c.strip()]
        if target_ids and '*' not in target_ids and msg_channel not in target_ids:
            return
        content = data.get('content', '').strip()
        if not content:
            return
        raw_ts = data.get('timestamp')
        try:
            ts = datetime.fromisoformat(raw_ts.replace('Z', '+00:00')) if raw_ts else datetime.now(timezone.utc)
        except Exception:
            ts = datetime.now(timezone.utc)
        author = data.get('author', {}).get('username', 'Analyst')
        print(f"\n[DISCORD ALERT RECEIVED] #{msg_channel} | {author}: {content}\n", flush=True)
        try:
            alert = Alert(
                source='discord',
                channel_id=msg_channel,
                author=author,
                raw_text=content,
                timestamp=ts,
            )
            self.ingestion.submit(alert)
        except Exception as exc:
            logger.error(f"Failed to submit Discord alert: {exc}")

    def stop(self):
        self._running = False
        if self._ws:
            asyncio.create_task(self._ws.close())
