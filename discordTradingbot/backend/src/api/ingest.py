"""Single-process ingestion seam. Consumers drain app.state.ingestion."""
import inspect
import hashlib
import json
import time
from collections import OrderedDict
from datetime import datetime
from queue import Full, Queue
from threading import Lock
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, field_validator


class Alert(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    source: Literal['discord']
    channel_id: str = Field(min_length=1, max_length=128)
    author: str = Field(min_length=1, max_length=256)
    raw_text: str = Field(min_length=1, max_length=16000)
    timestamp: datetime

    @field_validator('timestamp')
    @classmethod
    def timezone_required(cls, value):
        if value.utcoffset() is None:
            raise ValueError('timestamp must include a timezone')
        return value


class IngestionQueue:
    """Atomic bounded FIFO and five-minute content deduplication.

    Timestamp is excluded so browser and notification deliveries deduplicate.
    Queue saturation never reserves a fingerprint. State is volatile.
    """
    def __init__(self, capacity=1000, clock=time.monotonic, dedup_capacity=10000):
        self._queue = Queue(maxsize=capacity)
        self._seen = OrderedDict()
        self._lock = Lock()
        self._clock = clock
        self._dedup_capacity = dedup_capacity

    def submit(self, alert: Alert):
        digest = hashlib.sha256(json.dumps(
            [alert.source, alert.channel_id, alert.author, alert.raw_text],
            ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()
        with self._lock:
            now = self._clock()
            while self._seen and next(iter(self._seen.values())) <= now - 300:
                self._seen.popitem(last=False)
            if digest in self._seen:
                raise HTTPException(409, 'Duplicate alert within 300 seconds')
            if len(self._seen) >= self._dedup_capacity:
                raise HTTPException(503, 'Deduplication capacity reached; retry later')
            try:
                self._queue.put_nowait(alert)
            except Full:
                raise HTTPException(503, 'Ingestion queue full; retry later') from None
            self._seen[digest] = now
        return digest

    def get_nowait(self) -> Alert:
        """Raises queue.Empty when no alert is available."""
        return self._queue.get_nowait()


async def submit_alert(ingestion, alert):
    result = ingestion.submit(alert)
    return await result if inspect.isawaitable(result) else result


def create_app(ingestion=None):
    app = FastAPI(title='Discord Alert Ingestion')
    app.state.ingestion = ingestion if ingestion is not None else IngestionQueue()
    app.add_middleware(CORSMiddleware, allow_origins=['https://discord.com'],
                       allow_methods=['POST'], allow_headers=['Content-Type', 'Authorization'])

    @app.post('/api/ingest/alert', status_code=202)
    async def ingest(alert: Alert):
        identity = await submit_alert(app.state.ingestion, alert)
        return {'status': 'queued', 'alert_id': identity}

    return app


app = create_app()
