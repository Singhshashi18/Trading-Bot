import json
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import httpx
import pytest
from pydantic import ValidationError
from src.config import Settings
from src.brokers.webull import WebullBroker, sign_request
from src.brokers.webull_signer import build_stop_loss_payload
from src.database import Database
from src.execution.order_manager import OrderManager
from src.models.schemas import OrderRequest, TradeSignal
from src.risk.risk_manager import RiskManager
from src.brokers.symbols import occ_symbol
from test_paper_broker import contract


def test_official_signature_vector():
    headers = {'host': 'api.webull.com', 'x-app-key': '776da210ab4a452795d74e726ebd74b6', 'x-timestamp': '2022-01-04T03:55:31Z',
        'x-signature-version': '1.0', 'x-signature-algorithm': 'HMAC-SHA1', 'x-signature-nonce': '48ef5afed43d4d91ae514aaeafbc29ba'}
    # Published Webull signature example, not a recomputed expected value.
    value = sign_request('/trade/place_order', {'a1': 'webull', 'a2': '123', 'a3': 'xxx', 'q1': 'yyy'},
        '{"k1":123,"k2":"this is the api request body","k3":true,"k4":{"foo":[1,2]}}', headers, '0f50a2e853334a9aae1a783bee120c1f')
    assert value == 'kvlS6opdZDhEBo5jq40nHYXaLvM='


@pytest.mark.asyncio
async def test_wire_contract_and_sandbox():
    c = contract()
    requests = []
    def handler(req):
        requests.append(req)
        assert req.url.host == 'api.sandbox.webull.com'
        assert req.headers['x-signature-algorithm'] == 'HMAC-SHA256'
        assert req.headers['x-signature'] and req.headers['x-signature-nonce']
        path = req.url.path
        if path.endswith('/balances/get'):
            return httpx.Response(200, json={'account_currency_assets': [{'currency': 'USD', 'cash_balance': '25000', 'option_buying_power': '24000'}]})
        if path.endswith('/contracts/list'):
            return httpx.Response(200, json=[{'symbol': occ_symbol(c)}])
        if path.endswith('/snapshots/list'):
            return httpx.Response(200, json=[{'symbol': occ_symbol(c), 'bid': '1.95', 'ask': '2', 'quote_time': int(datetime.now(timezone.utc).timestamp() * 1000)}])
        if path.endswith('/place'):
            payload = json.loads(req.content)
            assert payload['new_orders'][0]['position_intent'] == 'BUY_TO_OPEN'
            return httpx.Response(200, json={})
        if path.endswith('/orders/get'):
            return httpx.Response(200, json={'client_order_id': 'test', 'status': 'FILLED', 'filled_quantity': '2', 'filled_price': '2'})
        raise AssertionError(path)
    settings = Settings(webull_app_key='test', webull_app_secret='test', webull_account_id='test', _env_file=None)
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        broker = WebullBroker(settings, client)
        assert await broker.get_balance() == 24000
        assert (await broker.get_option_chain('SPY'))[0].contract == c
        result = await broker.place_limit_order(OrderRequest(contract=c, side='BUY', quantity=2, limit_price=2, reference_price=2, client_order_id='test'))
        assert result.filled_quantity == 2
    assert len({r.headers['x-signature-nonce'] for r in requests}) == len(requests)


def test_live_requires_opt_in():
    with pytest.raises(ValueError, match='disabled'):
        WebullBroker(Settings(webull_paper_trading=False, _env_file=None))


@pytest.mark.asyncio
async def test_underlying_leg_decoding_and_targeted_quotes():
    c = contract()
    seen = []
    def handler(req):
        seen.append(req)
        if req.url.path.endswith('/positions/list'):
            return httpx.Response(200, json=[{'symbol': c.symbol, 'instrument_type': 'OPTION', 'option_strategy': 'SINGLE', 'quantity': '2', 'cost_price': '2', 'last_price': '1.95', 'legs': [{'symbol': c.symbol, 'option_expire_date': str(c.expiry), 'option_type': 'CALL', 'option_exercise_price': '600', 'option_contract_multiplier': '100'}]}])
        if req.url.path.endswith('/contracts/list'):
            assert req.url.params['option_symbols'] == occ_symbol(c)
            return httpx.Response(200, json={'data': [{'symbol': occ_symbol(c), 'tradable_status': 'OC', 'multiplier': '100', 'def_type': 'STANDARD'}]})
        assert req.url.params['symbols'] == occ_symbol(c)
        return httpx.Response(200, json=[{'symbol': occ_symbol(c), 'bid': '1.95', 'ask': '2', 'quote_time': int(datetime.now(timezone.utc).timestamp() * 1000)}])
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        broker = WebullBroker(Settings(webull_app_key='test', webull_app_secret='test', webull_account_id='test', _env_file=None), client)
        assert (await broker.get_positions())[0].contract == c
        assert (await broker.get_quote(c)).contract == c
        await broker.get_quote(c)
        assert len(seen) == 3


def _stale_quote_handler(c, age_seconds):
    def handler(req):
        if req.url.path.endswith('/contracts/list'):
            return httpx.Response(200, json={'data': [{'symbol': occ_symbol(c), 'tradable_status': 'OC', 'multiplier': '100'}]})
        ts = datetime.now(timezone.utc) - timedelta(seconds=age_seconds)
        return httpx.Response(200, json=[{'symbol': occ_symbol(c), 'bid': '1.95', 'ask': '2', 'quote_time': int(ts.timestamp() * 1000)}])
    return handler


def test_effective_quote_age_is_paper_only_and_env_overridable():
    paper = Settings(active_broker='webull', webull_paper_trading=True, _env_file=None)
    assert paper.effective_max_quote_age() == 86400
    custom = Settings(active_broker='webull', webull_paper_trading=True, webull_paper_max_quote_age=3600, _env_file=None)
    assert custom.effective_max_quote_age() == 3600
    live = Settings(active_broker='webull', webull_paper_trading=False, live_trading_enabled=True,
        webull_paper_max_quote_age=3600, _env_file=None)
    assert live.effective_max_quote_age() == 30
    with pytest.raises(ValidationError):
        Settings(max_quote_age=301, _env_file=None)


@pytest.mark.asyncio
async def test_sandbox_allows_stale_quote_but_honours_tight_override():
    c = contract()
    settings = Settings(active_broker='webull', webull_app_key='test', webull_app_secret='test', webull_account_id='test', _env_file=None)
    async with httpx.AsyncClient(transport=httpx.MockTransport(_stale_quote_handler(c, 2 * 3600))) as client:
        broker = WebullBroker(settings, client)
        assert str((await broker.validate_contract(c)).ask) == '2'
    tight = Settings(active_broker='webull', webull_paper_max_quote_age=60,
        webull_app_key='test', webull_app_secret='test', webull_account_id='test', _env_file=None)
    async with httpx.AsyncClient(transport=httpx.MockTransport(_stale_quote_handler(c, 2 * 3600))) as client:
        broker = WebullBroker(tight, client)
        with pytest.raises(ValueError, match='Stale or future quote'):
            await broker.validate_contract(c)


@pytest.mark.asyncio
async def test_sandbox_entry_completes_through_order_manager_with_stale_quote(tmp_path):
    c = contract()
    stale = datetime.now(timezone.utc) - timedelta(hours=2)
    def handler(req):
        path = req.url.path
        if path.endswith('/balances/get'):
            return httpx.Response(200, json={'account_currency_assets': [{'currency': 'USD', 'cash_balance': '25000', 'option_buying_power': '24000'}]})
        if path.endswith('/contracts/list'):
            return httpx.Response(200, json=[{'symbol': occ_symbol(c)}])
        if path.endswith('/snapshots/list'):
            return httpx.Response(200, json=[{'symbol': occ_symbol(c), 'bid': '1.95', 'ask': '2', 'quote_time': int(stale.timestamp() * 1000)}])
        if path.endswith('/place'):
            return httpx.Response(200, json={})
        if path.endswith('/orders/get'):
            return httpx.Response(200, json={'client_order_id': req.url.params['client_order_id'], 'status': 'FILLED', 'filled_quantity': '25', 'filled_price': '2'})
        raise AssertionError(path)
    settings = Settings(active_broker='webull', webull_app_key='test', webull_app_secret='test', webull_account_id='test', _env_file=None)
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        manager = OrderManager(WebullBroker(settings, client), RiskManager(settings),
            Database(f'sqlite+aiosqlite:///{tmp_path}/test.db'))
        await manager.initialize()
        order = await manager.handle(TradeSignal(action='ENTRY', contract=c, limit_price=2))
        assert order.status == 'FILLED'
        assert manager.positions[c.key].quantity == 25
        await manager.db.close()


@pytest.mark.asyncio
async def test_live_still_rejects_stale_quote():
    c = contract()
    settings = Settings(active_broker='webull', webull_paper_trading=False, live_trading_enabled=True,
        webull_app_key='test', webull_app_secret='test', webull_account_id='test', _env_file=None)
    async with httpx.AsyncClient(transport=httpx.MockTransport(_stale_quote_handler(c, 120))) as client:
        broker = WebullBroker(settings, client)
        with pytest.raises(ValueError, match='Stale or future quote'):
            await broker.validate_contract(c)


@pytest.mark.asyncio
async def test_liquidate_only_contract_can_be_quoted_but_not_entered():
    c = contract()
    def handler(req):
        if req.url.path.endswith('/contracts/list'):
            return httpx.Response(200, json={'data': [{'symbol': occ_symbol(c), 'tradable_status': 'CO', 'multiplier': '100'}]})
        return httpx.Response(200, json=[{'symbol': occ_symbol(c), 'bid': '1.95', 'ask': '2', 'quote_time': int(datetime.now(timezone.utc).timestamp() * 1000)}])
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        broker = WebullBroker(Settings(webull_app_key='test', webull_app_secret='test', webull_account_id='test', _env_file=None), client)
        assert str((await broker.get_quote(c)).bid) == '1.95'
        with pytest.raises(ValueError, match='liquidate-only'):
            await broker.validate_contract(c)


def test_stop_loss_payload_shape():
    c = contract()
    payload = build_stop_loss_payload('acct-1', c, 2, Decimal('1.70'), 'stopcid123')
    order = payload['new_orders'][0]
    assert payload['account_id'] == 'acct-1'
    assert order['order_type'] == 'STOP_LOSS'
    assert order['stop_price'] == '1.70'
    assert order['side'] == 'SELL'
    assert order['position_intent'] == 'SELL_TO_CLOSE'
    assert 'limit_price' not in order
    assert order['legs'][0]['option_type'] == c.contract_type


@pytest.mark.asyncio
async def test_place_stop_order_hits_webull():
    c = contract()
    seen = []

    def handler(req):
        seen.append(req)
        if req.url.path.endswith('/place'):
            body = json.loads(req.content)
            assert body['new_orders'][0]['order_type'] == 'STOP_LOSS'
            assert body['new_orders'][0]['stop_price'] == '1.70'
            return httpx.Response(200, json={})
        if req.url.path.endswith('/orders/get'):
            return httpx.Response(200, json={
                'client_order_id': 'stopcid123', 'status': 'PENDING',
                'filled_quantity': '0', 'orders': [{
                    'client_order_id': 'stopcid123', 'status': 'PENDING',
                    'filled_quantity': '0', 'side': 'SELL', 'quantity': '2',
                    'symbol': c.symbol,
                }],
            })
        raise AssertionError(req.url.path)

    settings = Settings(webull_app_key='test', webull_app_secret='test', webull_account_id='test', _env_file=None)
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        broker = WebullBroker(settings, client)
        # Seed request map decode path via get_order after place
        order = await broker.place_stop_order(c, 2, Decimal('1.70'), 'stopcid123')
        assert order.id == 'stopcid123'
        assert order.status == 'PENDING'
    assert any(r.url.path.endswith('/place') for r in seen)
