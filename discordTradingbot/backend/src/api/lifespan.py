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
from src.history import current_alert_id
from src.explanations import humanize_alert_note


def build_lifespan(app, manager, bus, settings, broker, database, parser, background, risk_update_model):
    async def consume():
        uncertain = set()
        while True:
            if uncertain:
                try:
                    for identity in tuple(uncertain):
                        await app.state.history.update_alert(identity, 'Review required', 'Database interruption during processing; inspect broker orders. Not automatically replayed.')
                        uncertain.remove(identity)
                except Exception:
                    await asyncio.sleep(2)
                    continue
            try:
                job = await app.state.history.next()
            except Exception:
                if manager.risk.state in (BotState.RUNNING, BotState.PAUSED):
                    manager.risk.state = BotState.RECONCILIATION_REQUIRED
                await asyncio.sleep(2)
                continue
            if job is None:
                await asyncio.sleep(.1)
                continue
            alert_id, alert = job
            try:
                stored = await app.state.history.update_alert(alert_id, 'Processing', 'Parsing alert; execution not yet evaluated')
                await bus.publish('ALERT_RECEIVED', stored)
                age = (datetime.now(timezone.utc) - alert.timestamp).total_seconds()
                max_age = getattr(settings, 'max_alert_age_seconds', 3600)
                if age < -5 or age > max_age:
                    raise ValueError('Alert timestamp is stale or in the future')
                signal = await parser.parse(alert.raw_text, alert.timestamp)
                if signal is None:
                    raise ValueError('No unambiguous actionable signal')
                if getattr(settings, 'block_0dte', False) and signal.contract and signal.contract.expiry:
                    from zoneinfo import ZoneInfo
                    today_et = datetime.now(ZoneInfo('America/New_York')).date()
                    exp = signal.contract.expiry
                    exp_day = exp.date() if hasattr(exp, 'date') else exp
                    if exp_day == today_et:
                        raise ValueError('0DTE entries blocked by policy')
                sym = signal.contract.symbol if signal.contract else ''
                strike = f" {signal.contract.strike}" if signal.contract and signal.contract.strike else ''
                cp = 'C' if signal.contract and str(signal.contract.contract_type).upper().endswith('CALL') else ('P' if signal.contract else '')
                exp = f" {signal.contract.expiry.strftime('%m/%d')}" if signal.contract and signal.contract.expiry else ''
                desc = f"{signal.action} {sym}{strike}{cp}{exp}".strip()
                await app.state.history.update_alert(alert_id, 'Parsed', 'Parsed; risk and execution checks pending', desc)
                await bus.publish('ALERT_PARSED', {'id': alert_id, 'understood_as': desc, 'signal': signal.model_dump(mode='json')})
                context = current_alert_id.set(alert_id)
                try:
                    result = await manager.handle(signal)
                finally:
                    current_alert_id.reset(context)
                result_status = getattr(result, 'status', None)
                state = 'Filled' if result_status == 'FILLED' else 'Ordered' if result_status in ('PENDING', 'PARTIAL') else 'Rejected' if result_status in ('CANCELLED', 'REJECTED') else 'Applied'
                await app.state.history.update_alert(alert_id, state, f'Broker status: {result_status}' if result_status else 'Position-management directive applied')
                await bus.publish('ALERT_EXECUTED', {'id': alert_id, 'result': result.model_dump(mode='json') if hasattr(result, 'model_dump') else result})
            except Exception as exc:
                detail = str(exc) if isinstance(exc, ValueError) else 'Execution failed; inspect audit logs'
                note = humanize_alert_note(detail)
                state = ('Review required' if manager.risk.state == BotState.RECONCILIATION_REQUIRED or not isinstance(exc, ValueError) else
                         'Ignored' if 'No unambiguous' in detail else 'Rejected')
                event = 'ALERT_REVIEW_REQUIRED' if state == 'Review required' else 'ALERT_REJECTED'
                try:
                    await app.state.history.update_alert(alert_id, state, note)
                    await manager.audit(event, detail)
                    await bus.publish(event, {'id': alert_id, 'reason': note, 'engine_reason': detail})
                except Exception:
                    uncertain.add(alert_id)
                    manager.risk.state = BotState.RECONCILIATION_REQUIRED
                    await asyncio.sleep(2)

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
        await app.state.history.interrupt_unfinished()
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
        async with database.sessions() as session:
            last_pause = await session.scalar(select(AuditLog).where(AuditLog.event == 'MANUAL_PAUSE').order_by(AuditLog.id.desc()).limit(1))
        if (settings.pause_on_start or (last_pause and last_pause.detail == 'True')) and manager.risk.state == BotState.RUNNING:
            manager.risk.set_paused(True)
        # Restore Discord channel registry (enabled/disabled) saved from Integrations UI.
        from src.api.integrations_route import apply_channels_to_settings, load_channel_registry
        try:
            registry = await load_channel_registry(database, settings)
            if registry:
                apply_channels_to_settings(settings, registry)
        except Exception:
            pass

        core_tasks: list[asyncio.Task] = []
        listener_tasks: list[asyncio.Task] = []
        app.state.listener_tasks = listener_tasks

        async def start_discord_listeners():
            for task in list(listener_tasks):
                task.cancel()
            for task in list(listener_tasks):
                with suppress(asyncio.CancelledError):
                    await task
            listener_tasks.clear()
            user_token = settings.discord_user_token.get_secret_value()
            bot_token = settings.discord_bot_token.get_secret_value()
            if user_token:
                from src.listeners.native_discord_listener import NativeDiscordListener
                channels = list(dict.fromkeys(
                    channel.strip() for channel in settings.discord_alert_channel_id.split(',') if channel.strip()
                ))
                for channel in channels:
                    poller = NativeDiscordListener(
                        user_token, channel, app.state.ingestion,
                        interval_seconds=settings.scrape_interval_seconds,
                        allow_bots=True, checkpoint_store=app.state.history,
                    )
                    listener_tasks.append(asyncio.create_task(poller.run()))
            elif bot_token:
                from src.listeners.discord_bot_listener import DiscordBotListener
                listener = DiscordBotListener(bot_token, settings.discord_alert_channel_id, app.state.ingestion)
                listener_tasks.append(asyncio.create_task(listener.run()))

        app.state.restart_discord_listeners = start_discord_listeners

        if background:
            core_tasks = [
                asyncio.create_task(consume()),
                asyncio.create_task(monitor()),
                asyncio.create_task(Reconciler(manager).run()),
            ]
            await start_discord_listeners()
        try:
            yield
        finally:
            for task in [*listener_tasks, *core_tasks]:
                task.cancel()
            for task in [*listener_tasks, *core_tasks]:
                with suppress(asyncio.CancelledError):
                    await task
            if parser.client:
                await parser.client.close()
            if hasattr(broker, 'close'):
                await broker.close()
            await database.close()

    return lifespan
