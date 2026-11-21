import asyncio
from datetime import date, datetime, timezone
from decimal import Decimal
import pytest
from src.api.ingest import Alert
from src.config import Settings
from src.database import Database
from src.models.schemas import Contract, ContractType, SignalAction, TradeSignal
from src.parsers.ai_parser import HybridParser
from src.risk.risk_manager import BotState, RiskManager


@pytest.mark.asyncio
async def test_node_1_alert_payload_ingestion():
    alert = Alert(
        raw_text='@Unraveller in NVDA 12/18 240C @ 1.62 @everyone',
        author='atul',
        channel_id='1567443943954583633',
        timestamp=datetime.now(timezone.utc),
        source='discord',
    )
    assert alert.channel_id == '1567443943954583633'
    assert 'NVDA' in alert.raw_text
    assert alert.source == 'discord'


@pytest.mark.asyncio
async def test_node_2_signal_parsing_logic():
    parser = HybridParser()
    now = datetime.now(timezone.utc)
    res = await parser.parse('@Unraveller in NVDA 12/18 240C @ 1.62 @everyone', now)
    assert res is not None
    assert res.action == SignalAction.ENTRY
    assert res.symbol == 'NVDA'
    assert res.contract is not None
    assert res.contract.strike == Decimal('240')
    assert res.contract.expiry.month == 12
    assert res.contract.contract_type == ContractType.CALL


@pytest.mark.asyncio
async def test_node_3_risk_manager_budget_and_limits():
    settings = Settings()
    risk = RiskManager(settings)
    assert risk.state == BotState.RUNNING
    contract = Contract(symbol='NVDA', strike=Decimal('240'), expiry=date(2026, 12, 18), contract_type=ContractType.CALL)
    sig = TradeSignal(
        action=SignalAction.ENTRY,
        contract=contract,
        symbol='NVDA',
        limit_price=Decimal('1.62'),
        raw_text='@Unraveller in NVDA 12/18 240C @ 1.62 @everyone',
        timestamp=datetime.now(timezone.utc),
    )
    qty = risk.size_entry(sig, Decimal('1.62'), Decimal('100000.00'), [])
    assert qty > 0
    assert qty * Decimal('1.62') * 100 <= Decimal('5000')


@pytest.mark.asyncio
async def test_node_4_off_hours_quote_handling():
    from src.parsers.chain_validator import validate_contract
    from src.models.schemas import OptionQuote
    contract = Contract(symbol='NVDA', strike=Decimal('240'), expiry=date(2026, 12, 18), contract_type=ContractType.CALL)
    quote = OptionQuote(
        contract=contract,
        bid=Decimal('1.58'),
        ask=Decimal('1.62'),
        timestamp=datetime(2026, 11, 4, 21, 0, 0, tzinfo=timezone.utc),
    )
    with pytest.raises(ValueError, match='Stale or future quote'):
        validate_contract(contract, [quote], max_age=30, now=datetime.now(timezone.utc))


@pytest.mark.asyncio
async def test_node_5_alerts_lifecycle_recording():
    from src.api.alerts_store import global_alerts_store
    now = datetime.now(timezone.utc)
    rec = global_alerts_store.record_received('test-node-5', '@Unraveller in NVDA 12/18 240C @ 1.62', 'test_user', '1567443943954583633', now)
    assert rec.status == 'Processing'
    global_alerts_store.record_parsed('test-node-5', 'ENTRY NVDA 240C 12/18', 'Risk checks passed')
    assert rec.understood_as == 'ENTRY NVDA 240C 12/18'
    global_alerts_store.record_rejected('test-node-5', 'Market closed (Off-hours)')
    assert rec.status == 'Rejected'
    assert 'Off-hours' in rec.note


@pytest.mark.asyncio
async def test_node_6_safe_broker_no_unsafe_fallbacks():
    from src.brokers.webull import WebullBroker
    broker = WebullBroker(Settings(_env_file=None, webull_app_key='unit-test',
                                  webull_app_secret='unit-test', webull_account_id='unit-test'))
    # Mock request to simulate failure
    async def failing_request(*args, **kwargs):
        raise ValueError('Simulated broker network failure')
    broker._request = failing_request
    with pytest.raises(ValueError, match='Webull balance unavailable'):
        await broker.get_balance()
    with pytest.raises(ValueError, match='Simulated broker network failure'):
        await broker.get_positions()
    await broker.close()


@pytest.mark.asyncio
async def test_node_7_pause_reset_and_reconciliation_unlatch():
    risk = RiskManager()
    risk.state = BotState.RECONCILIATION_REQUIRED
    # Unlatching RECONCILIATION_REQUIRED works via set_paused(False)
    risk.set_paused(False)
    assert risk.state == BotState.RUNNING

    # Unlatching circuit breaker with explicit reset_latch=True
    risk.state = BotState.PAUSED_CIRCUIT_BREAKER
    risk.set_paused(False, reset_latch=True)
    assert risk.state == BotState.RUNNING

    # Emergency stop must not clear via API reset
    risk.state = BotState.EMERGENCY_STOP
    with pytest.raises(ValueError, match='Emergency stop'):
        risk.set_paused(False, reset_latch=True)
    assert risk.state == BotState.EMERGENCY_STOP
