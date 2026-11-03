import asyncio
import secrets
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timezone
from decimal import Decimal
from queue import Empty
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from src.api.ingest import create_app as ingestion_app
from src.api.websocket import EventBus
from src.brokers.paper import PaperBroker
from src.brokers.webull import WebullBroker
from src.brokers.schwab import SchwabBroker
from src.config import Settings
from src.database import Database
from src.execution.order_manager import OrderManager
from src.execution.reconciler import Reconciler
from src.models.db_models import AuditLog, TradeRow
from src.models.schemas import OptionQuote, TradeSignal
from src.notifications.discord_notifier import DiscordNotifier
from src.parsers.ai_parser import HybridParser
from src.risk.risk_manager import BotState, RiskManager


class PauseRequest(BaseModel):
    paused: bool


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

    async def consume():
        while True:
            try:
                alert = app.state.ingestion.get_nowait()
            except Empty:
                await asyncio.sleep(.1)
                continue
            await bus.publish('ALERT_RECEIVED', alert.model_dump(mode='json'))
            try:
                age = (datetime.now(timezone.utc) - alert.timestamp).total_seconds()
                if age < -5 or age > 30:
                    raise ValueError('Alert timestamp is stale or in the future')
                signal = await parser.parse(alert.raw_text, alert.timestamp)
                if signal is None:
                    raise ValueError('No unambiguous actionable signal')
                await bus.publish('ALERT_PARSED', signal.model_dump(mode='json'))
                result = await manager.handle(signal)
                await bus.publish('ALERT_EXECUTED', result.model_dump(mode='json') if hasattr(result, 'model_dump') else result)
            except Exception as exc:
                detail = str(exc) if isinstance(exc, ValueError) else 'Execution failed; inspect audit logs'
                await manager.audit('ALERT_REJECTED', detail)
                await bus.publish('ALERT_REJECTED', {'reason': detail})

    async def monitor():
        while True:
            try:
                await manager.monitor()
            except Exception:
                manager.risk.state = BotState.RECONCILIATION_REQUIRED
                await manager.audit('MONITOR_FAILED', 'Quote, broker or database error; new entries blocked')
            await asyncio.sleep(2)

    @asynccontextmanager
    async def lifespan(application):
        await manager.initialize()
        async with database.sessions() as session:
            config = await session.scalar(select(AuditLog).where(AuditLog.event == 'CONFIG_UPDATED').order_by(AuditLog.id.desc()).limit(1))
            last_stop = await session.scalar(select(AuditLog).where(AuditLog.event.in_(['EMERGENCY_STOP', 'CIRCUIT_BREAKER_TRIGGERED', 'ORDER_UNCERTAIN', 'RECONCILIATION_DRIFT', 'MONITOR_FAILED', 'RECONCILIATION_FAILED', 'EXIT_FAILED'])).order_by(AuditLog.id.desc()).limit(1))
            trades = (await session.scalars(select(TradeRow))).all()
        if config:
            import json
            for key, value in RiskUpdate.model_validate_json(config.detail).model_dump().items():
                setattr(settings, key, value)
        if isinstance(broker, PaperBroker):
            # Rebuild simulator account from durable fills, retaining protective stops.
            broker.cash = settings.initial_balance + sum((
                (Decimal(row.price) * row.quantity * 100 * (-1 if row.side == 'BUY' else 1) - Decimal(row.fee)) for row in trades), Decimal(0))
            broker._positions = {key: p.model_copy(deep=True) for key, p in manager.positions.items()}
        if last_stop:
            manager.risk.state = BotState.EMERGENCY_STOP if last_stop.event == 'EMERGENCY_STOP' else BotState.PAUSED_CIRCUIT_BREAKER if last_stop.event == 'CIRCUIT_BREAKER_TRIGGERED' else BotState.RECONCILIATION_REQUIRED
        await manager.recover_orders()
        await Reconciler(manager).once()
        tasks = []
        if background:
            tasks = [asyncio.create_task(consume()), asyncio.create_task(monitor()), asyncio.create_task(Reconciler(manager).run())]
        try:
            yield
        finally:
            for task in tasks:
                task.cancel()
            for task in tasks:
                with suppress(asyncio.CancelledError):
                    await task
            if parser.client:
                await parser.client.close()
            if hasattr(broker, 'close'):
                await broker.close()
            await database.close()
    app.router.lifespan_context = lifespan

    @app.middleware('http')
    async def authenticate(request: Request, call_next):
        if request.method != 'OPTIONS' and request.url.path != '/health':
            actual = request.headers.get('authorization', '')
            if not secrets.compare_digest(actual, f'Bearer {token}'):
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

    @app.get('/api/events')
    async def events():
        return bus.history

    @app.post('/api/control/pause')
    async def pause(body: PauseRequest):
        try:
            async with manager._lock:
                manager.risk.set_paused(body.paused)
                await manager.audit('MANUAL_PAUSE', str(body.paused))
            return {'state': manager.risk.state}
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
            # Tighten existing stops; never widen them with a settings update.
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
        # Browser WebSocket cannot set Authorization. Send token as a subprotocol,
        # never in a URL or access log. Frontend proxy preserves this header.
        protocols = ws.headers.get('sec-websocket-protocol', '').split(',')
        protocols = [p.strip() for p in protocols]
        if not any(secrets.compare_digest(p, 'auth.' + token) for p in protocols):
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
    return app
