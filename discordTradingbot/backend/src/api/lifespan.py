import asyncio
import json
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timezone
from decimal import Decimal
from queue import Empty
from sqlalchemy import select
from src.brokers.paper import PaperBroker
from src.execution.reconciler import Reconciler
from src.models.db_models import AuditLog, TradeRow
from src.risk.risk_manager import BotState


def build_lifespan(app, manager, bus, settings, broker, database, parser, background, risk_update_model):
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
                max_age = getattr(settings, 'max_alert_age_seconds', 3600)
                if age < -5 or age > max_age:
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
            last_stop = await session.scalar(select(AuditLog).where(AuditLog.event.in_([
                'EMERGENCY_STOP', 'CIRCUIT_BREAKER_TRIGGERED', 'ORDER_UNCERTAIN',
                'RECONCILIATION_DRIFT', 'MONITOR_FAILED', 'RECONCILIATION_FAILED', 'EXIT_FAILED'
            ])).order_by(AuditLog.id.desc()).limit(1))
            trades = (await session.scalars(select(TradeRow))).all()
        if config:
            for key, value in risk_update_model.model_validate_json(config.detail).model_dump().items():
                setattr(settings, key, value)
        if isinstance(broker, PaperBroker):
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
            user_token = settings.discord_user_token.get_secret_value()
            bot_token = settings.discord_bot_token.get_secret_value()
            if user_token:
                from src.listeners.native_discord_listener import NativeDiscordListener
                poller = NativeDiscordListener(user_token, settings.discord_alert_channel_id, app.state.ingestion, interval_seconds=settings.scrape_interval_seconds, allow_bots=True)
                tasks.append(asyncio.create_task(poller.run()))
            elif bot_token:
                from src.listeners.discord_bot_listener import DiscordBotListener
                listener = DiscordBotListener(bot_token, settings.discord_alert_channel_id, app.state.ingestion)
                tasks.append(asyncio.create_task(listener.run()))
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

    return lifespan
