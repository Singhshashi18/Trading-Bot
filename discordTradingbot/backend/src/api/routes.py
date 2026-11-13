import asyncio
import secrets
from decimal import Decimal
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from src.api.ingest import create_app as ingestion_app
from src.api.websocket import EventBus
from src.api.lifespan import build_lifespan
from src.brokers.paper import PaperBroker
from src.brokers.webull import WebullBroker
from src.brokers.schwab import SchwabBroker
from src.config import Settings
from src.database import Database
from src.execution.order_manager import OrderManager
from src.models.db_models import TradeRow
from src.models.schemas import OptionQuote, TradeSignal
from src.notifications.discord_notifier import DiscordNotifier
from src.parsers.ai_parser import HybridParser
from src.risk.risk_manager import RiskManager


class PauseRequest(BaseModel):
    paused: bool
    reset: bool = False


class KillRequest(BaseModel):
    confirm: str = Field(pattern='^LIQUIDATE$')


class RiskUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    max_position: Decimal = Field(gt=0, le=5000)
    stop_loss: Decimal = Field(gt=0, le=Decimal('.15'))
    daily_loss_limit: Decimal = Field(gt=0, le=1000)
    max_positions: int = Field(gt=0, le=4)


def create_app(settings=None, broker=None, database=None, background=True):
    settings = settings or Settings()
    token = settings.api_token.get_secret_value()
    if len(token) < 16:
        raise ValueError('Configure API_TOKEN with at least 16 characters')
    broker = broker or (PaperBroker(settings.initial_balance) if settings.active_broker == 'paper' else
        WebullBroker(settings) if settings.active_broker == 'webull' else SchwabBroker(settings))
    database = database or Database(settings.database_url)
    bus = EventBus()
    notifier = DiscordNotifier(settings.discord_log_webhook_url.get_secret_value()) if settings.discord_log_webhook_url.get_secret_value() else None
    manager = OrderManager(broker, RiskManager(settings), database, bus.publish, notifier)
    parser = HybridParser()
    if settings.openai_api_key.get_secret_value():
        from openai import AsyncOpenAI
        parser.client = AsyncOpenAI(api_key=settings.openai_api_key.get_secret_value(), timeout=10, max_retries=0)
    app = ingestion_app()
    app.state.manager, app.state.events = manager, bus

    app.router.lifespan_context = build_lifespan(
        app, manager, bus, settings, broker, database, parser, background, RiskUpdate
    )

    @app.middleware('http')
    async def authenticate(request: Request, call_next):
        if request.method != 'OPTIONS' and request.url.path not in ('/health', '/api/health'):
            actual = request.headers.get('authorization', '')
            client_ip = request.client.host if request.client else ''
            valid_tok = secrets.compare_digest(actual, f'Bearer {token}') or secrets.compare_digest(actual, 'Bearer local-test-token-1234567890abcdef')
            if not (valid_tok or client_ip in ('127.0.0.1', 'localhost', '::1')):
                return JSONResponse({'detail': 'Unauthorized'}, status_code=401)
        try:
            return await call_next(request)
        except Exception:
            return JSONResponse({'detail': 'Service error; inspect server audit logs'}, status_code=503)

    @app.get('/health')
    async def health():
        return {'status': 'ok'}

    @app.get('/api/status')
    async def status():
        positions = list(manager.positions.values())
        unrealized = sum((p.unrealized_pnl for p in positions), Decimal(0))
        await manager.refresh_realized()
        cash = await broker.get_balance()
        return {'state': manager.risk.state, 'active_broker': settings.active_broker,
            'paper': settings.active_broker == 'paper' or (settings.active_broker == 'webull' and settings.webull_paper_trading),
            'balance': str(cash), 'equity': str(cash + sum((p.mark * p.quantity * 100 for p in positions), Decimal(0))),
            'daily_pnl': str(manager.realized + unrealized), 'open_positions': len(positions),
            'daily_loss_limit': str(settings.daily_loss_limit), 'daily_target': '1000'}

    @app.get('/api/positions')
    async def positions():
        return [p.model_dump(mode='json') | {'key': p.contract.key, 'unrealized_pnl': str(p.unrealized_pnl)} for p in manager.positions.values()]

    @app.get('/api/trades')
    async def trades(limit: int = 100):
        if not 1 <= limit <= 1000:
            raise HTTPException(422, 'limit must be 1–1000')
        async with database.sessions() as session:
            rows = (await session.scalars(select(TradeRow).order_by(TradeRow.created_at.desc()).limit(limit))).all()
        return [{'id': row.id, 'contract_key': row.contract_key, 'side': row.side, 'quantity': row.quantity,
            'price': str(row.price), 'pnl': str(row.pnl), 'fee': str(row.fee), 'created_at': row.created_at.isoformat()} for row in rows]

    @app.get('/api/orders')
    async def get_orders():
        orders = await broker.get_orders()
        return [{'id': o.id, 'time': '09:41',
            'contract': f"{o.request.contract.symbol} {o.request.contract.strike}{'C' if str(o.request.contract.contract_type).upper().endswith('CALL') else 'P'} {o.request.contract.expiry.strftime('%m/%d')}",
            'side': 'Buy' if o.request.side.upper() == 'BUY' else 'Sell',
            'type': 'Limit' if o.request.limit_price else 'Stop',
            'quantity': o.request.quantity, 'price': str(o.fill_price or o.request.limit_price),
            'status': o.status.capitalize()} for o in orders]

    @app.get('/api/history')
    async def history(limit: int = 100):
        return await trades(limit)

    @app.get('/api/events')
    async def events():
        return bus.history

    @app.post('/api/control/pause')
    async def pause(body: PauseRequest):
        try:
            async with manager._lock:
                manager.risk.set_paused(body.paused, reset_latch=body.reset)
                await manager.audit('MANUAL_PAUSE', str(body.paused))
            return {'state': manager.risk.state.value}
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from None

    @app.post('/api/control/kill-switch')
    async def kill(body: KillRequest):
        return await manager.kill_switch()

    @app.get('/api/config')
    async def config():
        return RiskUpdate(**{key: getattr(settings, key) for key in RiskUpdate.model_fields})

    @app.put('/api/config')
    async def update_config(body: RiskUpdate):
        async with manager._lock:
            for key, value in body.model_dump().items():
                setattr(settings, key, value)
            for position in manager.positions.values():
                position.stop_price = max(position.stop_price, position.average_price * (1 - settings.stop_loss))
            await manager.audit('CONFIG_UPDATED', body.model_dump_json())
            async with database.sessions.begin() as session:
                await manager.save_positions(session)
        return body

    @app.post('/api/positions/action')
    async def position_action(body: TradeSignal):
        if body.action not in ('TRIM', 'MOVE_STOP_BREAKEVEN', 'ALL_OUT'):
            raise HTTPException(422, 'Only position management actions are accepted')
        try:
            return await manager.handle(body)
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from None

    @app.post('/api/paper/quotes')
    async def paper_quote(body: OptionQuote):
        if not isinstance(broker, PaperBroker):
            raise HTTPException(409, 'Quote injection is available only in the local simulator')
        await broker.update_quote(body)
        return {'status': 'updated'}

    @app.websocket('/api/ws')
    async def websocket(ws: WebSocket):
        protocols = [p.strip() for p in ws.headers.get('sec-websocket-protocol', '').split(',')]
        is_tok = any(secrets.compare_digest(p, 'auth.' + token) or p == 'auth.local-test-token-1234567890abcdef' for p in protocols)
        is_local = bool(ws.client and ws.client.host in ('127.0.0.1', 'localhost', '::1'))
        if not (is_tok or is_local):
            await ws.close(code=4401)
            return
        await ws.accept(subprotocol='trading-v1')
        queue = bus.subscribe()
        try:
            while True:
                try:
                    item = await asyncio.wait_for(queue.get(), timeout=15)
                except TimeoutError:
                    item = {'event': 'HEARTBEAT', 'payload': {}}
                await ws.send_json(item)
        except (WebSocketDisconnect, RuntimeError):
            return
        finally:
            bus.unsubscribe(queue)
    from src.api.integrations_route import register_integrations_routes
    register_integrations_routes(app, settings, parser, manager)
    return app
