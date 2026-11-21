"""Desk health, alert timeline, order cancel, and full history export."""
from datetime import datetime, timezone
from fastapi import HTTPException
from fastapi.responses import PlainTextResponse
from sqlalchemy import select, desc
from src.history import alert_dict, order_dict, utc
from src.models.db_models import AlertRow, AuditLog, OrderRow, TradeRow


def register_desk_ops(app, manager, broker, database, settings):
    @app.get('/api/health/desk')
    async def desk_health():
        last_audit = None
        async with database.sessions() as session:
            row = await session.scalar(select(AuditLog).order_by(desc(AuditLog.id)).limit(1))
            if row:
                last_audit = {'event': row.event, 'detail': row.detail[:200], 'at': utc(row.created_at).isoformat()}
        discord_user = bool(settings.discord_user_token.get_secret_value())
        discord_bot = bool(settings.discord_bot_token.get_secret_value())
        webull = bool(settings.webull_app_key.get_secret_value() and settings.webull_account_id)
        return {
            'state': manager.risk.state.value,
            'database': database.engine.dialect.name,
            'active_broker': settings.active_broker,
            'paper': settings.active_broker == 'paper' or (settings.active_broker == 'webull' and settings.webull_paper_trading),
            'live_trading_enabled': settings.live_trading_enabled,
            'open_positions': len(manager.positions),
            'pending_orders': len(manager.pending),
            'software_stops_only': manager.software_stops_only,
            'protection_mode': manager.protection_mode,
            'order_timeout_seconds': int(getattr(settings, 'order_timeout_seconds', 300) or 300),
            'discord': {
                'channel_id': settings.discord_alert_channel_id or None,
                'user_token_configured': discord_user,
                'bot_token_configured': discord_bot,
                'mode': 'bot' if discord_bot else ('user_token' if discord_user else 'none'),
                'compliance_note': 'Official bot or client bridge is preferred. Personal user-token scrape risks Discord ToS.',
            },
            'webull_configured': webull,
            'openai_configured': bool(settings.openai_api_key.get_secret_value()),
            'last_audit': last_audit,
            'checked_at': datetime.now(timezone.utc).isoformat(),
        }

    @app.get('/api/alerts/{alert_id}/timeline')
    async def alert_timeline(alert_id: str):
        async with database.sessions() as session:
            alert = await session.get(AlertRow, alert_id)
            if alert is None:
                raise HTTPException(404, 'Alert not found')
            orders = (await session.scalars(select(OrderRow).where(OrderRow.source_alert_id == alert_id)
                      .order_by(OrderRow.created_at.asc()))).all()
            order_ids = {o.id for o in orders}
            trades = []
            if order_ids:
                rows = (await session.scalars(select(TradeRow).order_by(TradeRow.created_at.asc()))).all()
                trades = [r for r in rows if r.id.rsplit(':', 1)[0] in order_ids]
            audits = (await session.scalars(select(AuditLog).where(AuditLog.detail.contains(alert_id))
                      .order_by(AuditLog.created_at.asc()).limit(50))).all()
            # Also pull recent reject/execute audits without id when status explains it
            steps = [
                {'at': utc(alert.received_at).isoformat(), 'stage': 'captured', 'title': 'Captured from Discord',
                 'detail': f'#{alert.channel_id} · {alert.author}', 'ok': True},
                {'at': utc(alert.timestamp).isoformat(), 'stage': 'message_time', 'title': 'Original message time',
                 'detail': alert.raw_text[:240], 'ok': True},
            ]
            if alert.understood_as and alert.understood_as != 'Pending analysis':
                steps.append({'at': utc(alert.received_at).isoformat(), 'stage': 'parsed', 'title': 'Understood as',
                              'detail': alert.understood_as, 'ok': True})
            for order in orders:
                steps.append({'at': utc(order.created_at).isoformat(), 'stage': 'order',
                              'title': f'Order {order.status}', 'detail': order_dict(order)['contract'], 'ok': order.status in ('FILLED', 'PENDING', 'PARTIAL')})
            for trade in trades:
                steps.append({'at': utc(trade.created_at).isoformat(), 'stage': 'fill',
                              'title': f'Fill {trade.side} x{trade.quantity}',
                              'detail': f'{trade.contract_key} @ {trade.price}', 'ok': True})
            for audit in audits:
                steps.append({'at': utc(audit.created_at).isoformat(), 'stage': 'audit',
                              'title': audit.event, 'detail': audit.detail[:240], 'ok': 'FAIL' not in audit.event})
            status = alert.status
            if status in ('Rejected', 'Ignored', 'Review required'):
                steps.append({'at': utc(alert.received_at).isoformat(), 'stage': 'outcome',
                              'title': status, 'detail': alert.note, 'ok': False})
            elif status in ('Filled', 'Ordered', 'Applied'):
                steps.append({'at': utc(alert.received_at).isoformat(), 'stage': 'outcome',
                              'title': status, 'detail': alert.note, 'ok': True})
            return {
                'alert': alert_dict(alert),
                'steps': steps,
                'orders': [order_dict(o) for o in orders],
                'trades': [{'id': t.id, 'contract_key': t.contract_key, 'side': t.side, 'quantity': t.quantity,
                            'price': str(t.price), 'pnl': str(t.pnl), 'created_at': utc(t.created_at).isoformat()} for t in trades],
            }

    @app.post('/api/orders/{order_id}/cancel')
    async def cancel_order(order_id: str):
        try:
            async with manager._lock:
                try:
                    result = await broker.cancel_order(order_id)
                except Exception as cancel_exc:
                    cleared = await manager.clear_orphan_order(order_id)
                    if cleared:
                        return cleared
                    raise cancel_exc
                await manager._record_fill(result)
                manager.pending.pop(order_id, None)
                if hasattr(manager, 'pending_since'):
                    manager.pending_since.pop(order_id, None)
                for position in manager.positions.values():
                    if getattr(position, 'broker_stop_order_id', None) == order_id:
                        position.broker_stop_order_id = None
                await manager.audit('ORDER_CANCEL_REQUESTED', order_id)
            return {'id': result.id, 'status': result.status}
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from None
        except Exception as exc:
            raise HTTPException(503, f'Cancel failed: {exc}') from None

    @app.post('/api/orders/reconcile-orphans')
    async def reconcile_orphans():
        async with manager._lock:
            from src.execution.order_recovery import OrderRecovery
            await OrderRecovery.clear_orphan_orders(
                broker, database, manager.history, manager.pending, manager.audit,
                only_acked=False,
            )
        return {'ok': True, 'pending_orders': len(manager.pending)}

    @app.get('/api/export/history')
    async def export_history(limit: int = 5000):
        if not 1 <= limit <= 20000:
            raise HTTPException(422, 'limit must be 1–20000')
        async with database.sessions() as session:
            rows = (await session.scalars(select(TradeRow).order_by(TradeRow.created_at.desc()).limit(limit))).all()
        lines = ['Time,Contract,Side,Quantity,Price,Fee,Net PnL']
        for r in rows:
            lines.append(','.join([
                utc(r.created_at).isoformat(),
                r.contract_key.replace(',', ' '),
                r.side,
                str(r.quantity),
                str(r.price),
                str(r.fee),
                str(r.pnl),
            ]))
        return PlainTextResponse('\n'.join(lines) + '\n', media_type='text/csv')

    @app.get('/api/portfolio/concentration')
    async def concentration():
        by_symbol = {}
        for p in manager.positions.values():
            sym = p.contract.symbol
            premium = float(p.mark) * p.quantity * 100
            entry = by_symbol.setdefault(sym, {'symbol': sym, 'positions': 0, 'contracts': 0, 'mark_premium': 0.0, 'unrealized_pnl': 0.0})
            entry['positions'] += 1
            entry['contracts'] += p.quantity
            entry['mark_premium'] += premium
            entry['unrealized_pnl'] += float(p.unrealized_pnl)
        total = sum(v['mark_premium'] for v in by_symbol.values()) or 1.0
        rows = sorted(by_symbol.values(), key=lambda r: r['mark_premium'], reverse=True)
        for r in rows:
            r['pct_of_book'] = round(100 * r['mark_premium'] / total, 2)
        correlated = sum(r['mark_premium'] for r in rows if r['symbol'] in ('SPY', 'QQQ', 'IWM', 'DIA'))
        return {
            'symbols': rows,
            'total_mark_premium': round(total if by_symbol else 0.0, 2),
            'index_beta_premium': round(correlated, 2),
            'index_beta_pct': round(100 * correlated / total, 2) if by_symbol else 0.0,
            'note': 'Mark premium ≈ mark × contracts × 100. Index basket is SPY/QQQ/IWM/DIA only.',
        }

    @app.get('/api/live-checklist')
    async def live_checklist():
        checks = [
            {'id': 'app_key', 'label': 'Webull App Key', 'ok': bool(settings.webull_app_key.get_secret_value())},
            {'id': 'app_secret', 'label': 'Webull App Secret', 'ok': bool(settings.webull_app_secret.get_secret_value())},
            {'id': 'account_id', 'label': 'Webull Account ID', 'ok': bool(settings.webull_account_id)},
            {'id': 'live_flag', 'label': 'LIVE_TRADING_ENABLED=true', 'ok': bool(settings.live_trading_enabled)},
            {'id': 'not_paper', 'label': 'Paper/sandbox flag off for live', 'ok': not settings.webull_paper_trading and settings.active_broker == 'webull'},
            {'id': 'api_token', 'label': 'API_TOKEN configured', 'ok': len(settings.api_token.get_secret_value()) >= 16},
            {'id': 'discord', 'label': 'Discord channel + token/bot', 'ok': bool(settings.discord_alert_channel_id) and (bool(settings.discord_user_token.get_secret_value()) or bool(settings.discord_bot_token.get_secret_value()))},
        ]
        return {
            'ready': all(c['ok'] for c in checks),
            'checks': checks,
            'next_steps': [
                'Generate live AK/SK in Webull developer console (live toggle).',
                'Add VPS IP to OpenAPI whitelist if required.',
                'Run a $1–2 contract supervised live acceptance after sandbox certification.',
                'Confirm Non-Display market data only if live quotes are required.',
            ],
        }
