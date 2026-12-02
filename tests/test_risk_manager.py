from datetime import datetime, timedelta, timezone
from decimal import Decimal
import pytest
from src.config import Settings
from src.risk.risk_manager import RiskManager, BotState
from src.models.schemas import TradeSignal, Position, Contract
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


def test_planned_stop_blocked_when_exceeding_remaining_daily_budget():
    settings = Settings(max_position=Decimal('210'), daily_loss_limit=Decimal('50'),
                        stop_loss=Decimal('0.15'), max_positions=1)
    s = TradeSignal(action='ENTRY', contract=contract(), limit_price=2)
    # 1 contract @ $2.00 with a 15% stop → $30 planned loss; flat day allows it.
    assert RiskManager(settings).size_entry(s, Decimal(2), Decimal(700), [], Decimal(0)) == 1
    # Down $40 → $10 remaining < $30 planned → blocked.
    with pytest.raises(ValueError, match='daily loss budget'):
        RiskManager(settings).size_entry(s, Decimal(2), Decimal(700), [], Decimal(-40))
    # Down $20 → $30 remaining == $30 planned → allowed (only exceeding blocks).
    assert RiskManager(settings).size_entry(s, Decimal(2), Decimal(700), [], Decimal(-20)) == 1


def test_planned_stop_counts_open_losses_against_budget():
    settings = Settings(max_position=Decimal('210'), daily_loss_limit=Decimal('50'),
                        stop_loss=Decimal('0.15'), max_positions=4)
    s = TradeSignal(action='ENTRY', contract=contract(), limit_price=2)
    other = Contract(symbol='QQQ', strike=500,
                     expiry=datetime.now(timezone.utc).date() + timedelta(days=10),
                     contract_type='CALL')
    loser = Position(contract=other, quantity=1, average_price=2, mark='1.6', stop_price='1.7')
    assert loser.unrealized_pnl == Decimal('-40')
    with pytest.raises(ValueError, match='daily loss budget'):
        RiskManager(settings).size_entry(s, Decimal(2), Decimal(700), [loser], Decimal(0))


def test_contract_wording_variant_is_duplicate_and_chase_blocked():
    risk = RiskManager()
    first = signal()
    risk.remember(first)
    variant = TradeSignal(action='ENTRY', contract=contract(), limit_price=2, raw_text='different wording same strike')
    with pytest.raises(ValueError, match='Duplicate'):
        risk.size_entry(variant, Decimal(2), Decimal(25000), [])
    with pytest.raises(ValueError, match='slippage'):
        RiskManager().size_entry(signal(), Decimal('2.30'), Decimal(25000), [])
