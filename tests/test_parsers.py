from datetime import datetime, timezone
from decimal import Decimal
from types import SimpleNamespace
import pytest
from src.models.schemas import OptionQuote
from src.parsers.regex_rules import parse_regex
from src.parsers.chain_validator import validate_contract
from src.parsers.ai_parser import HybridParser, Extraction

NOW = datetime(2026, 11, 3, 12, tzinfo=timezone.utc)


@pytest.mark.parametrize('symbol', ['SPY', 'QQQ', 'AAPL', 'TSLA', 'NVDA'])
@pytest.mark.parametrize('kind,expected', [('C', 'CALL'), ('Calls', 'CALL'), ('P', 'PUT'), ('Puts', 'PUT')])
def test_entries(symbol, kind, expected):
    signal = parse_regex(f'BUY ${symbol} 600{kind} 11/06 @ 2.50', NOW)
    assert signal.contract.symbol == symbol
    assert signal.contract.contract_type == expected
    assert signal.contract.expiry.isoformat() == '2026-11-06'
    assert signal.limit_price == Decimal('2.50')


@pytest.mark.parametrize('text,action', [
    ('TRIM 50%', 'TRIM'),
    ('TRIM', 'TRIM'),
    ('ALL OUT', 'ALL_OUT'),
    ('EXIT', 'ALL_OUT'),
    ('CLOSE ALL', 'ALL_OUT'),
    ('STC', 'ALL_OUT'),
    ('MOVE STOP BREAKEVEN', 'MOVE_STOP_BREAKEVEN'),
    ('stop to BE', 'MOVE_STOP_BREAKEVEN'),
    ('STOP AT BE', 'MOVE_STOP_BREAKEVEN'),
    ('STOP TO BREAK EVEN', 'MOVE_STOP_BREAKEVEN'),
    ('RELOAD SPY 600C 2026-11-06 @ 2', 'RELOAD'),
])
def test_followups(text, action):
    assert parse_regex(text, NOW).action == action


@pytest.mark.parametrize('text', ['hello room', 'watch SPY 600C 11/06 @ 2', 'SPY 600C @ 2', 'SPY 600C 11/99 @ 2', 'SPY 600C 11/06 @ 0', 'SPY 600C 11/06 @ 2 QQQ 500P', 'do not buy SPY 600C 11/06 @ 2'])
def test_ambiguous_rejected(text):
    assert parse_regex(text, NOW) is None


def test_chain_validation():
    contract = parse_regex('SPY 600C 11/06 @ 2', NOW).contract
    quote = OptionQuote(contract=contract, bid='1.90', ask='2', timestamp=NOW)
    assert validate_contract(contract, [quote], now=NOW) == quote
    with pytest.raises(ValueError, match='spread'):
        validate_contract(contract, [quote.model_copy(update={'bid': Decimal('1')})], now=NOW)
    with pytest.raises(ValueError, match='not found'):
        validate_contract(contract, [], now=NOW)
    with pytest.raises(ValueError, match='Stale'):
        validate_contract(contract, [quote], now=NOW.replace(minute=1))


@pytest.mark.asyncio
async def test_ai_fallback_uses_structured_output():
    class Completions:
        async def parse(self, **kwargs):
            assert kwargs['model'] == 'gpt-4o-mini'
            result = Extraction(actionable=True, action='ENTRY', symbol='SPY', strike='600', expiry='2026-11-06', contract_type='CALL', limit_price='2')
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(parsed=result))])
    client = SimpleNamespace(chat=SimpleNamespace(completions=Completions()))
    result = await HybridParser(client).parse('Taking the six hundred calls on SPY this Friday for two dollars', NOW)
    assert result.contract.symbol == 'SPY'
    assert result.limit_price == 2


@pytest.mark.parametrize('text', ['ALL OUT QQQ 500C', 'TRIM SPY', 'TRIM ALL OUT', 'ALL OUT QQQ 500C 11/99'])
def test_incomplete_or_conflicting_followup_never_targets_unrelated_position(text):
    assert parse_regex(text, NOW) is None


@pytest.mark.parametrize('text', ['all out qqq', 'trim spy', 'All out QqQ'])
def test_case_does_not_bypass_followup_identity_checks(text):
    assert parse_regex(text, NOW) is None


def test_honeydrip_real_discord_inline_entry():
    text = '@Unraveller (Admin) 🔮 in GOOGL 11/6 280C @ 3.30 @everyone'
    signal = parse_regex(text, NOW)
    assert signal is not None
    assert signal.action == 'ENTRY'
    assert signal.contract.symbol == 'GOOGL'
    assert signal.contract.strike == Decimal('280')
    assert signal.contract.contract_type == 'CALL'
    assert signal.limit_price == Decimal('3.30')


@pytest.mark.parametrize('text', [
    '## CRCL 60 C 1/15/27 "3.21" @everyone',
    'CRCL 60 C 1/15/27 "3.21"',
    'CRCL 60 C 1/15/27 3.21',
])
def test_kingbee_compact_entry_without_buy_verb(text):
    signal = parse_regex(text, NOW)
    assert signal is not None
    assert signal.action == 'ENTRY'
    assert signal.contract.symbol == 'CRCL'
    assert signal.contract.strike == Decimal('60')
    assert signal.contract.contract_type == 'CALL'
    assert signal.contract.expiry.isoformat() == '2027-01-15'
    assert signal.limit_price == Decimal('3.21')


def test_compact_entry_without_premium_still_rejected():
    assert parse_regex('## CRCL 60 C 1/15/27 @everyone', NOW) is None


@pytest.mark.parametrize('text,symbol,strike,kind,expiry,limit', [
    ('Filled starters NVDA March 19th 170 Calls at 6.50 @here', 'NVDA', '170', 'CALL', '2027-03-19', '6.50'),
    ("Filled starters FIS March 19th 27' 27.5 Calls at 1.85 @here", 'FIS', '27.5', 'CALL', '2027-03-19', '1.85'),
    ('Filled on APTV January 15th 40 Calls starter size at 2.20 @here', 'APTV', '40', 'CALL', '2027-01-15', '2.20'),
    ('Filled starter position January 15th SPY 700 Puts at 7.65 @here', 'SPY', '700', 'PUT', '2027-01-15', '7.65'),
])
def test_month_name_filled_entries(text, symbol, strike, kind, expiry, limit):
    signal = parse_regex(text, NOW)
    assert signal is not None
    assert signal.action == 'ENTRY'
    assert signal.contract.symbol == symbol
    assert signal.contract.strike == Decimal(strike)
    assert signal.contract.contract_type == kind
    assert signal.contract.expiry.isoformat() == expiry
    assert signal.limit_price == Decimal(limit)


@pytest.mark.parametrize('text,action,symbol', [
    ('all out META @ 100%\n\n585C', 'ALL_OUT', 'META'),
    ('trimming META @ 85%\n\n585C', 'TRIM', 'META'),
    ('trimming META @ 85% @everyone\n\n590C', 'TRIM', 'META'),
    ('trimming QQQ @everyone +50 dollars per con', 'TRIM', 'QQQ'),
])
def test_followups_with_trailing_contract_noise(text, action, symbol):
    signal = parse_regex(text, NOW)
    assert signal is not None
    assert signal.action == action
    assert signal.symbol == symbol


def test_loading_inline_entry_with_premium():
    signal = parse_regex('<@123> loading SPY 11/24 709P @ 3.58 @everyone', NOW)
    assert signal is not None
    assert signal.action == 'ENTRY'
    assert signal.contract.symbol == 'SPY'
    assert signal.contract.strike == Decimal('709')
    assert signal.contract.contract_type == 'PUT'
    assert signal.limit_price == Decimal('3.58')


def test_loading_without_premium_still_rejected():
    assert parse_regex('loading SPY 11/24 709P @here', NOW) is None


def test_hybrid_prefers_regex_over_ai_for_compact_entry():
    import asyncio

    class Completions:
        async def parse(self, **kwargs):
            raise AssertionError('AI must not run when regex already matched')
    client = SimpleNamespace(chat=SimpleNamespace(completions=Completions()))
    result = asyncio.run(HybridParser(client).parse('## CRCL 60 C 1/15/27 "3.21" @everyone', NOW))
    assert result is not None
    assert result.contract.symbol == 'CRCL'
    assert result.limit_price == Decimal('3.21')


@pytest.mark.asyncio
async def test_ai_fallback_parses_unstructured_followups():
    class Completions:
        async def parse(self, **kwargs):
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(parsed=Extraction(
                actionable=True, action='ALL_OUT', symbol='NVDA', strike=None, expiry=None, contract_type=None, limit_price=None
            )))])
    client = SimpleNamespace(chat=SimpleNamespace(completions=Completions()))
    result = await HybridParser(client).parse('@Unraveller (Admin) 🔮 all out of NVDA @everyone', NOW)
    assert result is not None
    assert result.action == 'ALL_OUT'
    assert result.symbol == 'NVDA'
    assert result.contract is None
