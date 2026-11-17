import asyncio
import json
import logging
import os
import random
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from src.api.ingest import Alert, submit_alert
from fastapi import HTTPException

logger = logging.getLogger(__name__)


class CLIExporterListener:
    def __init__(
        self,
        token: str,
        channel_id: str,
        ingestion,
        cli_path: str = './tools/DiscordChatExporter/DiscordChatExporter.Cli',
        interval_seconds: int = 15,
        allow_bots: bool = False,
    ):
        self.token = token.strip()
        self.channel_id = str(channel_id).strip()
        self.ingestion = ingestion
        self.cli_path = cli_path
        self.interval = max(interval_seconds, 3)
        self.allow_bots = allow_bots
        self.last_message_id = None
        self._running = False

    async def run(self):
        self._running = True
        logger.info(f"Starting CLIExporterListener for channel {self.channel_id} (interval: {self.interval}s)")
        print(f"\n[CLI SCRAPER ONLINE] Watching Channel #{self.channel_id} | Interval: ~{self.interval}s\n", flush=True)
        # Perform initial sync to establish latest message ID watermark
        await self._sync_watermark()
        while self._running:
            try:
                jitter = random.uniform(0.5, 2.0)
                await asyncio.sleep(self.interval + jitter)
                if not self._running:
                    break
                await self._poll_once()
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.warning(f"Error during CLI scrape cycle: {exc}")
                await asyncio.sleep(5)

    async def _sync_watermark(self):
        try:
            msgs = await self._execute_export(after_id=None, limit_flag=True)
            if msgs:
                self.last_message_id = str(max(int(m.get('id', 0)) for m in msgs))
                logger.info(f"Initialized scraper watermark at message ID: {self.last_message_id}")
        except Exception as exc:
            logger.warning(f"Watermark sync warning: {exc}")

    async def _poll_once(self):
        target_channels = [c.strip() for c in self.channel_id.split(',') if c.strip()]
        for cid in target_channels:
            msgs = await self._execute_export(after_id=self.last_message_id, channel=cid)
            if not msgs:
                continue
            # Sort messages chronologically by ID
            msgs.sort(key=lambda m: int(m.get('id', 0)))
            for m in msgs:
                msg_id = str(m.get('id', ''))
                if m.get('author', {}).get('isBot') and not self.allow_bots:
                    continue
                content = m.get('content', '').strip()
                if not content:
                    continue
                author = m.get('author', {}).get('nickname') or m.get('author', {}).get('name', 'Analyst')
                raw_ts = m.get('timestamp')
                try:
                    ts = datetime.fromisoformat(raw_ts.replace('Z', '+00:00')) if raw_ts else datetime.now(timezone.utc)
                except Exception:
                    ts = datetime.now(timezone.utc)
                logger.info("CLI alert received for durable ingestion")
                try:
                    await submit_alert(self.ingestion, Alert(
                        source='discord',
                        channel_id=cid,
                        author=author,
                        raw_text=content,
                        timestamp=ts,
                    ))
                except HTTPException as exc:
                    if exc.status_code != 409:
                        logger.error('Durable CLI ingestion failed; cursor not advanced')
                        break
                except Exception:
                    logger.error('Durable CLI ingestion failed; cursor not advanced')
                    break
                self.last_message_id = msg_id

    async def _execute_export(self, after_id: str = None, channel: str = None, limit_flag: bool = False) -> list:
        cid = channel or (self.channel_id.split(',')[0].strip())
        if not os.path.exists(self.cli_path):
            logger.error(f"DiscordChatExporter binary not found at: {self.cli_path}")
            return []
        with tempfile.NamedTemporaryFile(suffix='.json', delete=False) as tmp:
            tmp_path = tmp.name
        try:
            cmd = [self.cli_path, 'export', '-c', cid, '-t', self.token, '-f', 'Json', '-o', tmp_path]
            if after_id:
                cmd.extend(['--after', str(after_id)])
            elif limit_flag:
                cmd.extend(['-p', '20'])
            proc = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.DEVNULL,
            )
            try:
                await asyncio.wait_for(proc.wait(), timeout=25.0)
            except asyncio.TimeoutError:
                proc.kill()
                logger.warning("DiscordChatExporter CLI timed out (25s)")
                return []
            if not os.path.exists(tmp_path) or os.path.getsize(tmp_path) == 0:
                return []
            with open(tmp_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            return data.get('messages', [])
        except Exception as exc:
            logger.warning(f"CLI export execution error: {exc}")
            return []
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
