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
    # Limit matches ask so this tests sizing math, not chase rejection.
    s = TradeSignal(action='ENTRY', contract=contract(), limit_price=ask)
    assert RiskManager().size_entry(s, Decimal(ask), Decimal(25000), []) == expected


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


def test_contract_wording_variant_is_duplicate_and_chase_blocked():
    risk = RiskManager()
    first = signal()
    risk.remember(first)
    variant = TradeSignal(action='ENTRY', contract=contract(), limit_price=2, raw_text='different wording same strike')
    with pytest.raises(ValueError, match='Duplicate'):
        risk.size_entry(variant, Decimal(2), Decimal(25000), [])
    with pytest.raises(ValueError, match='slippage'):
        RiskManager().size_entry(signal(), Decimal('2.30'), Decimal(25000), [])
