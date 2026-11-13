from decimal import Decimal
import pytest
from src.config import Settings
from src.risk.risk_manager import RiskManager, BotState
from src.models.schemas import TradeSignal, Position
from test_paper_broker import contract


def signal():
    return TradeSignal(action='ENTRY', contract=contract(), limit_price=2)


@pytest.mark.parametrize('ask,expected', [('2', 25), ('3', 16), ('50', 1)])
def test_position_size(ask, expected):
    assert RiskManager().size_entry(signal(), Decimal(ask), Decimal(25000), []) == expected


@pytest.mark.parametrize('loss,blocked', [('-999.99', False), ('-1000', True), ('-1050', True)])
def test_daily_loss_boundary(loss, blocked):
    risk = RiskManager()
    risk.update_pnl(Decimal(loss) / 2, Decimal(loss) / 2)
    assert (risk.state == BotState.PAUSED_CIRCUIT_BREAKER) == blocked
    if blocked:
        with pytest.raises(ValueError):
            risk.set_paused(False)
        risk.update_pnl(0, 0)
        assert risk.state == BotState.PAUSED_CIRCUIT_BREAKER


def test_levels_cap_and_pause():
    risk = RiskManager()
    assert risk.levels(2) == {'stop': Decimal('1.70'), 'target1': Decimal('2.20'), 'target2': Decimal('2.40')}
    p = Position(contract=contract(), quantity=25, average_price=2, mark=2, stop_price='1.7')
    with pytest.raises(ValueError):
        risk.size_entry(signal(), Decimal(2), Decimal(25000), [p])
    with pytest.raises(ValueError, match='concurrent'):
        risk.size_entry(signal(), Decimal(2), Decimal(25000), [p] * 4)
    risk.set_paused(True)
    with pytest.raises(ValueError, match='blocked'):
        risk.size_entry(signal(), Decimal(2), Decimal(25000), [])
    risk.set_paused(False)


def test_duplicate_expires_at_300_seconds():
    now = [0]
    risk = RiskManager(clock=lambda: now[0])
    s = signal()
    risk.remember(s)
    now[0] = 299
    with pytest.raises(ValueError, match='Duplicate'):
        risk.size_entry(s, Decimal(2), Decimal(25000), [])
    now[0] = 300
    assert risk.size_entry(s, Decimal(2), Decimal(25000), []) == 25
