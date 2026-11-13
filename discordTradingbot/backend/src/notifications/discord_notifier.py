"""Outbound events only; the webhook is never used for capture."""
import os
from urllib.parse import urlparse

import httpx

EVENTS = {
    'filled': ('Order filled', 0x22C55E),
    'trim': ('Position trimmed', 0x3B82F6),
    'stop_loss': ('Stop-loss hit', 0xEF4444),
    'circuit_breaker': ('Circuit breaker triggered', 0xF59E0B),
}


class DiscordNotifier:
    def __init__(self, webhook_url=None, client=None):
        self._url = webhook_url or os.environ.get('DISCORD_LOG_WEBHOOK_URL', '')
        url = urlparse(self._url)
        if (url.scheme != 'https' or url.hostname != 'discord.com'
                or not url.path.startswith('/api/webhooks/') or url.username or url.password):
            raise ValueError('Configure a valid Discord log webhook')
        self._client = client

    def notify(self, event, description):
        if event not in EVENTS:
            raise ValueError('Unsupported notification event')
        title, color = EVENTS[event]
        payload = {'embeds': [{'title': title, 'description': str(description)[:4096],
                               'color': color}], 'allowed_mentions': {'parse': []}}
        try:
            if self._client is not None:
                response = self._client.post(self._url, json=payload)
            else:
                response = httpx.post(self._url, json=payload, timeout=5, trust_env=False)
            response.raise_for_status()
        except httpx.HTTPError:
            # Never propagate exceptions containing the webhook credential URL.
            raise RuntimeError('Discord notification delivery failed') from None
