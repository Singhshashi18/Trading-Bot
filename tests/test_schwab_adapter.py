from urllib.parse import urlparse, parse_qs
import httpx
import pytest
from src.brokers.schwab import SchwabOAuth, SchwabBroker
from src.brokers.symbols import occ_symbol, parse_occ
from src.config import Settings
from src.models.schemas import OrderRequest
from test_paper_broker import contract


@pytest.mark.asyncio
async def test_pkce_state_and_token_exchange():
    requests = []
    def handler(req):
        requests.append(req)
        return httpx.Response(200, json={'access_token': 'test-access', 'refresh_token': 'test-refresh', 'expires_in': 1800})
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        oauth = SchwabOAuth('app', 'secret', 'https://127.0.0.1/callback', client)
        params = parse_qs(urlparse(oauth.authorize_url(pkce=True)).query)
        assert len(params['code_challenge'][0]) == 43
        with pytest.raises(ValueError, match='state'):
            await oauth.exchange('code', 'wrong')
        await oauth.exchange('code', params['state'][0])
        assert 'code_verifier=' in requests[0].content.decode()
        assert await oauth.token() == 'test-access'
        with pytest.raises(ValueError):
            await oauth.exchange('code', params['state'][0])


@pytest.mark.asyncio
async def test_schwab_limit_order():
    c = contract()
    assert parse_occ(occ_symbol(c, True)) == c
    def handler(req):
        if req.method == 'POST':
            return httpx.Response(201, headers={'location': 'https://api.schwabapi.com/trader/v1/accounts/test/orders/123'})
        return httpx.Response(200, json={'orderId': 123, 'status': 'FILLED', 'filledQuantity': 2,
            'orderActivityCollection': [{'executionLegs': [{'quantity': 2, 'price': 2.0}]}]})
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        settings = Settings(live_trading_enabled=True, schwab_account_hash='test', schwab_access_token='test', _env_file=None)
        broker = SchwabBroker(settings, client)
        result = await broker.place_limit_order(OrderRequest(contract=c, side='BUY', quantity=2, limit_price=2, reference_price=2))
        assert result.id == '123'
        assert result.fill_price == 2


def test_live_gate():
    with pytest.raises(ValueError, match='disabled'):
        SchwabBroker(Settings(_env_file=None))
