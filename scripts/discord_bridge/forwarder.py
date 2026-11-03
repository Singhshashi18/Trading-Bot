"""Local-only HTTP delivery shared by capture adapters."""
from datetime import datetime, timezone
from urllib.parse import urlparse

import os
import httpx

DEFAULT_ENDPOINT = 'http://127.0.0.1:8000/api/ingest/alert'


class Forwarder:
    def __init__(self, endpoint=DEFAULT_ENDPOINT, client=None, api_token=None):
        url = urlparse(endpoint)
        if (url.scheme != 'http' or url.hostname not in ('127.0.0.1', 'localhost', '::1')
                or url.username or url.password or url.path != '/api/ingest/alert'):
            raise ValueError('Endpoint must be a loopback ingestion API URL')
        self.token = api_token or os.environ.get('API_TOKEN', '')
        self.endpoint = endpoint
        self.client = client

    def send(self, channel_id, author, raw_text, timestamp=None):
        payload = dict(source='discord', channel_id=channel_id, author=author,
                       raw_text=raw_text, timestamp=timestamp or datetime.now(timezone.utc).isoformat())
        headers = {'Authorization': 'Bearer ' + self.token} if self.token else {}
        if self.client is not None:
            response = self.client.post(self.endpoint, json=payload, headers=headers)
        else:
            response = httpx.post(self.endpoint, json=payload, headers=headers, timeout=5, trust_env=False)
        if response.status_code == 409:
            return False
        response.raise_for_status()
        return True
