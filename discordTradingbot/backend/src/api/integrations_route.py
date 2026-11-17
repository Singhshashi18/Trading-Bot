"""Integrations and credentials management endpoints."""
import os
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, SecretStr
from src.api.alerts_store import global_alerts_store

router = APIRouter(prefix='/api/integrations', tags=['integrations'])


class IntegrationsStatus(BaseModel):
    discord_channel_id: str
    discord_user_token_configured: bool
    discord_bot_token_configured: bool
    openai_key_configured: bool
    webull_configured: bool
    active_broker: str
    paper_trading: bool
    scrape_interval_seconds: int


class IntegrationsUpdate(BaseModel):
    discord_channel_id: str | None = None
    discord_user_token: str | None = None
    openai_api_key: str | None = None
    webull_app_key: str | None = None
    webull_app_secret: str | None = None
    webull_account_id: str | None = None
    active_broker: str | None = None
    paper_trading: bool | None = None


def register_integrations_routes(app, settings, parser, manager):
    @app.get('/api/integrations', response_model=IntegrationsStatus)
    async def get_integrations():
        user_tok = settings.discord_user_token.get_secret_value()
        bot_tok = settings.discord_bot_token.get_secret_value()
        oai_key = settings.openai_api_key.get_secret_value()
        wb_key = settings.webull_app_key.get_secret_value()
        return IntegrationsStatus(
            discord_channel_id=settings.discord_alert_channel_id,
            discord_user_token_configured=bool(user_tok and len(user_tok) > 10),
            discord_bot_token_configured=bool(bot_tok and len(bot_tok) > 10),
            openai_key_configured=bool(oai_key and len(oai_key) > 10),
            webull_configured=bool(wb_key and len(wb_key) > 5),
            active_broker=settings.active_broker,
            paper_trading=bool(settings.webull_paper_trading or settings.active_broker == 'paper'),
            scrape_interval_seconds=settings.scrape_interval_seconds,
        )

    @app.post('/api/integrations')
    async def update_integrations(body: IntegrationsUpdate):
        updated = []
        if body.discord_channel_id is not None:
            settings.discord_alert_channel_id = body.discord_channel_id.strip()
            updated.append('discord_channel_id')
        if body.discord_user_token is not None:
            val = body.discord_user_token.strip()
            settings.discord_user_token = SecretStr(val)
            updated.append('discord_user_token')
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

        await manager.audit('INTEGRATIONS_UPDATED', ', '.join(updated))
        return {'status': 'updated', 'fields': updated}

    @app.get('/api/alerts')
    async def get_captured_alerts(limit: int = 50):
        if not 1 <= limit <= 1000:
            raise HTTPException(422, 'limit must be 1–1000')
        return await manager.history.list_alerts(limit)

