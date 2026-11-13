import asyncio
import hashlib
import json
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from queue import Empty
from sqlalchemy import select
from src.api.alerts_store import global_alerts_store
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
            alert_id = f"alt-{hashlib.md5(f'{alert.raw_text}{alert.timestamp}'.encode()).hexdigest()[:8]}"
            stored = global_alerts_store.record_received(alert_id, alert.raw_text, alert.author, alert.channel_id, alert.timestamp)
            await bus.publish('ALERT_RECEIVED', stored.to_dict())
            try:
                age = (datetime.now(timezone.utc) - alert.timestamp).total_seconds()
                max_age = getattr(settings, 'max_alert_age_seconds', 3600)
                if age < -5 or age > max_age:
                    raise ValueError('Alert timestamp is stale or in the future')
                signal = await parser.parse(alert.raw_text, alert.timestamp)
                if signal is None:
                    raise ValueError('No unambiguous actionable signal')
                sym = signal.contract.symbol if signal.contract else ''
                strike = f" {signal.contract.strike}" if signal.contract and signal.contract.strike else ''
                cp = 'C' if signal.contract and str(signal.contract.contract_type).upper().endswith('CALL') else ('P' if signal.contract else '')
                exp = f" {signal.contract.expiry.strftime('%m/%d')}" if signal.contract and signal.contract.expiry else ''
                desc = f"{signal.action} {sym}{strike}{cp}{exp}".strip()
                global_alerts_store.record_parsed(alert_id, desc, f"Verified · Risk check passed")
                await bus.publish('ALERT_PARSED', {'id': alert_id, 'understood_as': desc, 'signal': signal.model_dump(mode='json')})
                result = await manager.handle(signal)
                global_alerts_store.record_executed(alert_id, "Order executed at broker")
                await bus.publish('ALERT_EXECUTED', {'id': alert_id, 'result': result.model_dump(mode='json') if hasattr(result, 'model_dump') else result})
            except Exception as exc:
                detail = str(exc) if isinstance(exc, ValueError) else 'Execution failed; inspect audit logs'
                global_alerts_store.record_rejected(alert_id, detail)
                await manager.audit('ALERT_REJECTED', detail)
                await bus.publish('ALERT_REJECTED', {'id': alert_id, 'reason': detail})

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
                'EMERGENCY_STOP', 'CIRCUIT_BREAKER_TRIGGERED'
            ])).where(AuditLog.created_at > datetime.now(timezone.utc) - timedelta(minutes=15)).order_by(AuditLog.id.desc()).limit(1))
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
        if settings.pause_on_start and manager.risk.state == BotState.RUNNING:
            manager.risk.set_paused(True)
        tasks = []
        if background:
            tasks = [asyncio.create_task(consume()), asyncio.create_task(monitor()), asyncio.create_task(Reconciler(manager).run())]
            user_token = settings.discord_user_token.get_secret_value()
            bot_token = settings.discord_bot_token.get_secret_value()
            if user_token:
                from src.listeners.native_discord_listener import NativeDiscordListener
                channels = list(dict.fromkeys(channel.strip() for channel in settings.discord_alert_channel_id.split(',') if channel.strip()))
                for channel in channels:
                    poller = NativeDiscordListener(user_token, channel, app.state.ingestion, interval_seconds=settings.scrape_interval_seconds, allow_bots=True)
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
