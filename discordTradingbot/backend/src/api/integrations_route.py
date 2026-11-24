"""Integrations and credentials management endpoints."""
from __future__ import annotations

import asyncio
import json
import re
from decimal import Decimal

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, SecretStr
from sqlalchemy import select

from src.models.db_models import AuditLog

CHANNEL_ID_RE = re.compile(r'^\d{5,32}$')
REGISTRY_EVENT = 'DISCORD_CHANNEL_REGISTRY'


class DiscordChannel(BaseModel):
    id: str
    enabled: bool = True
    label: str = ''


class IntegrationsStatus(BaseModel):
    discord_channel_id: str
    channels: list[DiscordChannel]
    discord_user_token_configured: bool
    discord_bot_token_configured: bool
    openai_key_configured: bool
    webull_configured: bool
    webull_account_id_masked: str
    webull_balance: str | None
    active_broker: str
    paper_trading: bool
    live_trading_enabled: bool
    scrape_interval_seconds: int
    listener_restart_supported: bool


class IntegrationsUpdate(BaseModel):
    discord_channel_id: str | None = None
    channels: list[DiscordChannel] | None = None
    discord_user_token: str | None = None
    openai_api_key: str | None = None
    webull_app_key: str | None = None
    webull_app_secret: str | None = None
    webull_account_id: str | None = None
    active_broker: str | None = None
    paper_trading: bool | None = None


def _mask_account(account_id: str) -> str:
    value = (account_id or '').strip()
    if not value:
        return ''
    if len(value) <= 8:
        return value[:2] + '…' + value[-2:]
    return value[:4] + '…' + value[-4:]


def _channels_from_csv(raw: str) -> list[DiscordChannel]:
    seen: set[str] = set()
    out: list[DiscordChannel] = []
    for part in (raw or '').split(','):
        cid = part.strip()
        if not cid or cid in seen:
            continue
        seen.add(cid)
        out.append(DiscordChannel(id=cid, enabled=True, label=''))
    return out


def _normalize_channels(channels: list[DiscordChannel]) -> list[DiscordChannel]:
    seen: set[str] = set()
    out: list[DiscordChannel] = []
    for row in channels:
        cid = str(row.id).strip()
        if not CHANNEL_ID_RE.match(cid):
            raise HTTPException(422, f'Invalid Discord channel id: {cid}')
        if cid in seen:
            continue
        seen.add(cid)
        out.append(DiscordChannel(id=cid, enabled=bool(row.enabled), label=(row.label or '').strip()[:64]))
    return out


def _enabled_csv(channels: list[DiscordChannel]) -> str:
    return ','.join(c.id for c in channels if c.enabled)


def _parse_registry(detail: str | None, fallback_csv: str) -> list[DiscordChannel]:
    if detail:
        try:
            raw = json.loads(detail)
            if isinstance(raw, list):
                return _normalize_channels([DiscordChannel.model_validate(item) for item in raw])
        except Exception:
            pass
    return _channels_from_csv(fallback_csv)


async def load_channel_registry(database, settings) -> list[DiscordChannel]:
    async with database.sessions() as session:
        row = await session.scalar(
            select(AuditLog)
            .where(AuditLog.event == REGISTRY_EVENT)
            .order_by(AuditLog.id.desc())
            .limit(1)
        )
    return _parse_registry(row.detail if row else None, settings.discord_alert_channel_id)


def apply_channels_to_settings(settings, channels: list[DiscordChannel]) -> None:
    settings.discord_alert_channel_id = _enabled_csv(channels)


def _discord_auth_headers(token: str) -> dict[str, str]:
    raw = (token or '').strip()
    auth = raw if raw.startswith('Bot ') else raw
    return {
        'Authorization': auth,
        'User-Agent': 'Mozilla/5.0 (compatible; OptionsDesk/1.0)',
        'Accept': '*/*',
    }


async def _fetch_discord_channel_name(client: httpx.AsyncClient, channel_id: str, token: str) -> str | None:
    try:
        resp = await client.get(
            f'https://discord.com/api/v10/channels/{channel_id}',
            headers=_discord_auth_headers(token),
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        name = (data.get('name') or '').strip() if isinstance(data, dict) else ''
        return name[:64] if name else None
    except Exception:
        return None


async def enrich_channel_names(channels: list[DiscordChannel], settings) -> list[DiscordChannel]:
    """Fill blank labels from Discord channel metadata when a token is available."""
    if not channels:
        return channels
    user_tok = settings.discord_user_token.get_secret_value()
    bot_tok = settings.discord_bot_token.get_secret_value()
    token = ''
    if user_tok and len(user_tok) > 10:
        token = user_tok
    elif bot_tok and len(bot_tok) > 10:
        token = bot_tok if bot_tok.startswith('Bot ') else f'Bot {bot_tok}'
    if not token:
        return channels

    missing = [c for c in channels if not (c.label or '').strip()]
    if not missing:
        return channels

    async with httpx.AsyncClient(timeout=4.0, trust_env=False) as client:
        names = await asyncio.gather(
            *[_fetch_discord_channel_name(client, c.id, token) for c in missing]
        )

    by_id = {c.id: name for c, name in zip(missing, names) if name}
    if not by_id:
        return channels

    enriched = [
        DiscordChannel(id=c.id, enabled=c.enabled, label=(c.label or '').strip() or by_id.get(c.id, ''))
        for c in channels
    ]
    return enriched


def register_integrations_routes(app, settings, parser, manager):
    @app.get('/api/integrations', response_model=IntegrationsStatus)
    async def get_integrations():
        channels = await load_channel_registry(manager.db, settings)
        if not channels:
            channels = _channels_from_csv(settings.discord_alert_channel_id)
        channels = await enrich_channel_names(channels, settings)
        user_tok = settings.discord_user_token.get_secret_value()
        bot_tok = settings.discord_bot_token.get_secret_value()
        oai_key = settings.openai_api_key.get_secret_value()
        wb_key = settings.webull_app_key.get_secret_value()
        balance = None
        try:
            cash = await manager.broker.get_balance()
            balance = str(Decimal(cash))
        except Exception:
            balance = None
        return IntegrationsStatus(
            discord_channel_id=settings.discord_alert_channel_id,
            channels=channels,
            discord_user_token_configured=bool(user_tok and len(user_tok) > 10),
            discord_bot_token_configured=bool(bot_tok and len(bot_tok) > 10),
            openai_key_configured=bool(oai_key and len(oai_key) > 10),
            webull_configured=bool(wb_key and len(wb_key) > 5 and settings.webull_account_id),
            webull_account_id_masked=_mask_account(settings.webull_account_id),
            webull_balance=balance,
            active_broker=settings.active_broker,
            paper_trading=bool(settings.webull_paper_trading or settings.active_broker == 'paper'),
            live_trading_enabled=bool(settings.live_trading_enabled),
            scrape_interval_seconds=settings.scrape_interval_seconds,
            listener_restart_supported=callable(getattr(app.state, 'restart_discord_listeners', None)),
        )

    @app.post('/api/integrations')
    async def update_integrations(body: IntegrationsUpdate):
        updated: list[str] = []
        restart_needed = False

        if body.channels is not None:
            channels = _normalize_channels(body.channels)
            apply_channels_to_settings(settings, channels)
            await manager.audit(REGISTRY_EVENT, json.dumps([c.model_dump() for c in channels]))
            updated.append('channels')
            restart_needed = True
        elif body.discord_channel_id is not None:
            channels = _channels_from_csv(body.discord_channel_id)
            apply_channels_to_settings(settings, channels)
            await manager.audit(REGISTRY_EVENT, json.dumps([c.model_dump() for c in channels]))
            updated.append('discord_channel_id')
            restart_needed = True

        if body.discord_user_token is not None:
            val = body.discord_user_token.strip()
            settings.discord_user_token = SecretStr(val)
            updated.append('discord_user_token')
            restart_needed = True
        if body.openai_api_key is not None:
            val = body.openai_api_key.strip()
            settings.openai_api_key = SecretStr(val)
            if val:
                from openai import AsyncOpenAI
                parser.client = AsyncOpenAI(api_key=val, timeout=10, max_retries=0)
            else:
                parser.client = None
            updated.append('openai_api_key')
        if body.webull_app_key is not None:
            settings.webull_app_key = SecretStr(body.webull_app_key.strip())
            updated.append('webull_app_key')
        if body.webull_app_secret is not None:
            settings.webull_app_secret = SecretStr(body.webull_app_secret.strip())
            updated.append('webull_app_secret')
        if body.webull_account_id is not None:
            settings.webull_account_id = body.webull_account_id.strip()
            updated.append('webull_account_id')
        if body.active_broker is not None and body.active_broker in ('paper', 'webull', 'schwab'):
            settings.active_broker = body.active_broker
            updated.append('active_broker')
        if body.paper_trading is not None:
            settings.webull_paper_trading = body.paper_trading
            updated.append('paper_trading')

        restarted = False
        if restart_needed and callable(getattr(app.state, 'restart_discord_listeners', None)):
            try:
                await app.state.restart_discord_listeners()
                restarted = True
            except Exception as exc:
                await manager.audit('DISCORD_LISTENER_RESTART_FAILED', str(exc)[:240])

        await manager.audit('INTEGRATIONS_UPDATED', ', '.join(updated) or 'none')
        return {
            'status': 'updated',
            'fields': updated,
            'restarted_listeners': restarted,
            'restart_required': restart_needed and not restarted,
        }
