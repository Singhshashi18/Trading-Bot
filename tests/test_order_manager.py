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
    await manager.broker.update_quote(OptionQuote(contract=c, bid='1.7', ask='1.75'))
    await manager.monitor()
    assert manager.positions == {}
    assert manager.realized == Decimal('-751.50')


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
