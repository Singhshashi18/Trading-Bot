"""Native asynchronous Discord REST API message listener."""
import asyncio
import logging
import random
from datetime import datetime, timezone
import httpx
from src.api.ingest import Alert, submit_alert
from fastapi import HTTPException

logger = logging.getLogger(__name__)


class NativeDiscordListener:
    def __init__(
        self,
        token: str,
        channel_id: str,
        ingestion,
        interval_seconds: int = 4,
        allow_bots: bool = True,
        checkpoint_store=None,
    ):
        self.checkpoint_store = checkpoint_store
        self.token = token.strip()
        self.channel_id = str(channel_id).strip()
        self.ingestion = ingestion
        self.interval = max(interval_seconds, 2)
        self.allow_bots = allow_bots
        self.last_message_id = None
        self._running = False
        self._is_bot = self.token.startswith('Bot ')

    def _build_headers(self) -> dict:
        auth = self.token if self._is_bot or self.token.startswith('Bot ') else self.token
        return {
            'Authorization': auth,
            'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) discord/0.0.55 Chrome/120.0.6099.291 Electron/28.2.10 Safari/537.36',
            'Accept': '*/*',
            'Accept-Language': 'en-US,en;q=0.9',
        }

    async def _fetch_messages(self, client: httpx.AsyncClient, after_id: str | None = None, before_id: str | None = None) -> list:
        cid = self.channel_id.split(',')[0].strip()
        url = f'https://discord.com/api/v10/channels/{cid}/messages'
        params = {'limit': 100}
        if before_id:
            params['before'] = str(before_id)
        elif after_id:
            params['after'] = str(after_id)
        try:
            resp = await client.get(url, headers=self._build_headers(), params=params, timeout=10.0)
            if resp.status_code == 429:
                retry_after = float(resp.json().get('retry_after', 2.0))
                logger.warning(f"Discord 429 rate limit hit; waiting {retry_after}s")
                await asyncio.sleep(retry_after)
                raise RuntimeError("Discord rate limited; retry without advancing cursor")
            resp.raise_for_status()
            data = resp.json()
            return data if isinstance(data, list) else []
        except Exception as exc:
            logger.warning("Discord polling unavailable; preserving cursor")
            raise RuntimeError("Discord polling unavailable") from None

    async def _sync_watermark(self, client: httpx.AsyncClient):
        if self.checkpoint_store:
            prior = await self.checkpoint_store.cursor(self.channel_id)
            if prior:
                self.last_message_id = prior
                return
        try:
            msgs = await self._fetch_messages(client, after_id=None)
            if msgs:
                # Set watermark to the second-to-last or latest so existing active alerts can process
                sorted_msgs = sorted(msgs, key=lambda m: int(m.get('id', 0)))
                self.last_message_id = str(sorted_msgs[-1].get('id'))
                logger.info(f"Initialized native scraper watermark at message ID: {self.last_message_id}")
                if self.checkpoint_store:
                    await self.checkpoint_store.save_cursor(self.channel_id, self.last_message_id)
                # First connection establishes a baseline; subsequent restarts use durable cursor.
            elif self.checkpoint_store:
                # Empty channel still needs a durable baseline for its first future message.
                self.last_message_id = '0'
                await self.checkpoint_store.save_cursor(self.channel_id, '0')
        except Exception:
            raise RuntimeError("Cannot establish Discord baseline") from None

    async def _process_message(self, m: dict, now: datetime):
        msg_id = str(m.get('id', ''))
        content = m.get('content', '').strip()
        # Fallback to embed description if content is empty
        if not content and m.get('embeds'):
            content = m['embeds'][0].get('description', '').strip()
        if not content:
            return True
        if m.get('author', {}).get('bot') and not self.allow_bots:
            return True
        author = m.get('author', {}).get('global_name') or m.get('author', {}).get('username', 'Analyst')
        raw_ts = m.get('timestamp')
        try:
            ts = datetime.fromisoformat(raw_ts.replace('Z', '+00:00')) if raw_ts else now
        except Exception:
            ts = now
        logger.info("Discord message received for ingestion")
        try:
            await submit_alert(self.ingestion, Alert(
                source='discord',
                channel_id=self.channel_id,
                author=author,
                raw_text=content,
                timestamp=ts,
            ))
            return True
        except HTTPException as exc:
            return exc.status_code == 409
        except Exception as ingest_err:
            logger.error("Durable Discord ingestion failed; cursor not advanced")
            return False

    async def _poll_once(self, client: httpx.AsyncClient):
        msgs = await self._fetch_messages(client, after_id=self.last_message_id)
        if not msgs:
            return
        # Discord returns newest first. When the first page is full, walk back
        # until we cross the durable cursor before advancing it: no skipped backlog.
        cursor = int(self.last_message_id or 0)
        collected = {int(m.get('id', 0)): m for m in msgs if int(m.get('id', 0)) > cursor}
        oldest = min(int(m.get('id', 0)) for m in msgs)
        while len(msgs) == 100 and oldest > cursor:
            msgs = await self._fetch_messages(client, before_id=str(oldest))
            if not msgs:
                break
            next_oldest = min(int(m.get('id', 0)) for m in msgs)
            if next_oldest >= oldest:
                raise RuntimeError('Discord pagination did not advance; cursor preserved')
            collected.update({int(m.get('id', 0)): m for m in msgs if int(m.get('id', 0)) > cursor})
            oldest = next_oldest
            if len(collected) > 10000:
                raise RuntimeError('Discord backlog exceeds safe batch limit; cursor preserved for review')
        sorted_msgs = [collected[key] for key in sorted(collected)]
        now = datetime.now(timezone.utc)
        for m in sorted_msgs:
            if not await self._process_message(m, now):
                break
            self.last_message_id = str(m.get('id', ''))
            if self.checkpoint_store:
                await self.checkpoint_store.save_cursor(self.channel_id, self.last_message_id)

    async def run(self):
        self._running = True
        print(f"\n[NATIVE DISCORD SCRAPER ONLINE] Watching Channel #{self.channel_id} | Interval: ~{self.interval}s\n", flush=True)
        async with httpx.AsyncClient(timeout=12.0) as client:
            while self._running:
                try:
                    await self._sync_watermark(client)
                    break
                except Exception:
                    logger.warning('Discord baseline unavailable; retrying without processing history')
                    await asyncio.sleep(3)
            while self._running:
                try:
                    jitter = random.uniform(0.2, 0.8)
                    await asyncio.sleep(self.interval + jitter)
                    if not self._running:
                        break
                    await self._poll_once(client)
                except asyncio.CancelledError:
                    break
                except Exception as exc:
                    logger.warning(f"Error during native scrape cycle: {exc}")
                    await asyncio.sleep(3)

