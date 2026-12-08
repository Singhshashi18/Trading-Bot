from decimal import Decimal
import pytest
from src.brokers.paper import PaperBroker
from src.config import Settings
from src.database import Database
from src.execution.order_manager import OrderManager
from src.execution.reconciler import Reconciler
from src.models.schemas import OptionQuote, TradeSignal
from src.risk.risk_manager import RiskManager, BotState
from test_paper_broker import contract


@pytest.fixture
async def manager(tmp_path):
    m = OrderManager(PaperBroker(), RiskManager(Settings(_env_file=None)), Database(f'sqlite+aiosqlite:///{tmp_path}/test.db'))
    await m.initialize()
    yield m
    await m.db.close()


@pytest.mark.asyncio
async def test_staged_trims_and_breakeven(manager):
    c = contract()
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.95', ask=2))
    assert (await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2))).filled_quantity == 25
    await manager.broker.update_quote(OptionQuote(contract=c, bid='2.2', ask='2.25'))
    await manager.monitor()
    assert manager.positions[c.key].quantity == 13
    assert manager.positions[c.key].stop_price == 2
    await manager.broker.update_quote(OptionQuote(contract=c, bid='2.4', ask='2.45'))
    await manager.monitor()
    assert manager.positions == {}
    assert manager.realized > 750


@pytest.mark.asyncio
async def test_stop_loss_and_no_ambiguous_followup(manager):
    with pytest.raises(ValueError, match='unambiguous'):
        await manager.handle(TradeSignal(action='ALL_OUT'))
    c = contract()
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.95', ask=2))
    await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2))
    assert manager.positions[c.key].broker_stop_order_id
    assert not manager.software_stops_only
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.7', ask='1.75'))
    await manager.monitor()
    assert manager.positions == {}
    assert manager.realized == Decimal('-751.50')


@pytest.mark.asyncio
async def test_duplicate_entry_blocked_while_long(manager):
    c = contract()
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.95', ask=2))
    await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2, raw_text='first entry'))
    assert c.key in manager.positions
    with pytest.raises(ValueError, match='Already long'):
        await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2, raw_text='second entry wording'))


@pytest.mark.asyncio
async def test_restore_native_stops_relinks_after_restart(manager):
    c = contract()
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.95', ask=2))
    await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2))
    stop_id = manager.positions[c.key].broker_stop_order_id
    assert stop_id
    manager.positions[c.key].broker_stop_order_id = None
    await manager.restore_native_stops()
    assert manager.positions[c.key].broker_stop_order_id == stop_id


@pytest.mark.asyncio
async def test_orphan_order_cleared_from_db(manager):
    from src.models.schemas import Order, OrderRequest
    c = contract()
    ghost = Order(
        id='orphan-working-1',
        request=OrderRequest(contract=c, side='BUY', quantity=1, limit_price=2, reference_price=2, client_order_id='orphan-working-1'),
        status='PENDING',
    )
    await manager.history.save_order(ghost)
    cleared = await manager.clear_orphan_order('orphan-working-1')
    assert cleared == {'id': 'orphan-working-1', 'status': 'CANCELLED', 'orphan': True}
    assert await manager.clear_orphan_order('orphan-working-1') is None


@pytest.mark.asyncio
async def test_kill_and_reconcile(manager):
    c = contract()
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.95', ask=2))
    await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2))
    result = await manager.kill_switch()
    assert result['complete']
    assert not await manager.broker.get_positions()
    assert manager.risk.state == BotState.EMERGENCY_STOP
    assert not await Reconciler(manager).once()


@pytest.mark.asyncio
async def test_partial_fill_cancel_is_recorded_once(manager):
    class PartialBroker(PaperBroker):
        async def place_limit_order(self, request):
            if request.side != 'BUY':
                return await super().place_limit_order(request)
            result = await super().place_limit_order(request.model_copy(update={'quantity': 2}))
            result.request = request
            result.status = 'PARTIAL'
            self._orders[result.id] = result
            return result.model_copy(deep=True)
    manager.broker = PartialBroker()
    c = contract()
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.95', ask=2))
    order = await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2))
    assert order.status == 'PARTIAL'
    assert manager.positions[c.key].quantity == 2
    await manager.monitor()
    assert manager.positions[c.key].quantity == 2
    result = await manager.kill_switch()
    assert result['complete']
    assert not manager.positions
    assert manager.realized == Decimal('-10.12')


@pytest.mark.asyncio
async def test_restart_restores_pending_reservation(manager):
    c = contract()
    await manager.broker.update_quote(OptionQuote(contract=c, bid='2', ask='2.1'))
    order = await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2))
    assert order.status == 'PENDING'
    restarted = OrderManager(manager.broker, RiskManager(Settings(_env_file=None)), manager.db)
    await restarted.initialize()
    await restarted.recover_orders()
    assert order.id in restarted.pending
    with pytest.raises(ValueError, match='pending'):
        await restarted.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2, raw_text='another alert'))


@pytest.mark.asyncio
async def test_bad_quote_does_not_block_other_positions_exit(manager):
    c = contract()
    second = c.model_copy(update={'symbol': 'QQQ'})
    for item in [c, second]:
        await manager.broker.update_quote(OptionQuote(contract=item, bid='1.95', ask=2))
        await manager.handle(TradeSignal(action='ENTRY', contract=item, limit_price=2))
    manager.broker._quotes.pop(c.key)
    await manager.broker.update_quote(OptionQuote(contract=second, bid='1.7', ask=3))
    await manager.monitor()
    assert c.key in manager.positions
    assert second.key not in manager.positions


@pytest.mark.asyncio
async def test_cancelled_pending_order_does_not_resurrect(manager):
    c = contract()
    await manager.broker.update_quote(OptionQuote(contract=c, bid=2, ask='2.1'))
    order = await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2))
    await manager.broker.cancel_order(order.id)
    await manager.monitor()
    restarted = OrderManager(manager.broker, RiskManager(Settings(_env_file=None)), manager.db)
    await restarted.initialize()
    await restarted.recover_orders()
    assert not restarted.pending


@pytest.mark.asyncio
async def test_reconciler_records_pending_fill_before_snapshot(manager):
    c = contract()
    await manager.broker.update_quote(OptionQuote(contract=c, bid=2, ask='2.1'))
    order = await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2))
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.95', ask=2))
    assert (await manager.broker.get_order(order.id)).status == 'FILLED'
    assert not await Reconciler(manager).once()
    assert manager.positions[c.key].quantity == 23
    await manager.monitor()
    assert manager.positions[c.key].quantity == 23


@pytest.mark.asyncio
async def test_partial_entry_residual_is_cancelled_to_allow_stop(manager):
    class PartialBroker(PaperBroker):
        async def place_limit_order(self, request):
            if request.side != 'BUY':
                return await super().place_limit_order(request)
            order = await super().place_limit_order(request.model_copy(update={'quantity': 2}))
            order.request = request
            order.status = 'PARTIAL'
            self._orders[order.id] = order
            return order.model_copy(deep=True)
    manager.broker = PartialBroker()
    c = contract()
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.95', ask=2))
    await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2))
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.7', ask='1.75'))
    await manager.monitor()
    assert not manager.positions
    assert not manager.pending


@pytest.mark.asyncio
async def test_order_poll_failure_does_not_block_other_stop(manager, monkeypatch):
    c = contract()
    other = c.model_copy(update={'symbol': 'QQQ'})
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.95', ask=2))
    await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2))
    await manager.broker.update_quote(OptionQuote(contract=other, bid=2, ask='2.1'))
    pending = await manager.handle(TradeSignal(action='ENTRY', contract=other, limit_price=2))
    original = manager.broker.get_order
    async def unavailable(order_id):
        if order_id == pending.id:
            raise RuntimeError('Broker status unavailable')
        return await original(order_id)
    monkeypatch.setattr(manager.broker, 'get_order', unavailable)
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.7', ask='1.75'))
    await manager.monitor()
    assert c.key not in manager.positions
    assert manager.risk.state == BotState.RECONCILIATION_REQUIRED


@pytest.mark.asyncio
async def test_realized_pnl_resets_at_et_midnight(manager):
    from datetime import datetime, timedelta, timezone
    from zoneinfo import ZoneInfo
    from src.models.db_models import TradeRow
    et_start = datetime.now(ZoneInfo('America/New_York')).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)
    async with manager.db.sessions.begin() as s:
        s.add(TradeRow(id='t-et-today', contract_key='SPY', side='SELL', quantity=1, price=1, fee=0, pnl=Decimal('44'), created_at=et_start + timedelta(hours=1)))
        s.add(TradeRow(id='t-et-yesterday', contract_key='SPY', side='SELL', quantity=1, price=1, fee=0, pnl=Decimal('100'), created_at=et_start - timedelta(seconds=1)))
    await manager.refresh_realized()
    assert manager.realized == Decimal('44')


def test_trading_day_start_pins_et_midnight():
    from datetime import datetime, timezone
    from src.execution.order_recovery import trading_day_start
    assert trading_day_start(datetime(2026, 12, 8, 4, 11, tzinfo=timezone.utc)) == datetime(2026, 12, 7, 5, 0, tzinfo=timezone.utc)
    assert trading_day_start(datetime(2026, 7, 8, 3, 0, tzinfo=timezone.utc)) == datetime(2026, 7, 7, 4, 0, tzinfo=timezone.utc)
