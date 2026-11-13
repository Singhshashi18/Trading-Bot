"""Schwab confidential-client OAuth and single-leg options adapter."""
import asyncio
import base64
import hashlib
import secrets
import time
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from urllib.parse import urlencode
import httpx
from src.brokers.base import BrokerBase
from src.parsers.chain_validator import validate_contract
from src.brokers.symbols import occ_symbol, parse_occ
from src.models.schemas import OptionQuote, Order, OrderRequest, Position


class SchwabOAuth:
    def __init__(self, app_key, app_secret, redirect_uri, client, access_token='', refresh_token='', token_sink=None):
        self.key, self.secret, self.redirect_uri, self.client = app_key, app_secret, redirect_uri, client
        self.access_token, self.refresh_token = access_token, refresh_token
        self.expires_at = time.monotonic() + 60 if access_token else 0
        self.token_sink = token_sink
        self._verifier = None
        self._state = None
        self._pkce = False
        self._lock = asyncio.Lock()

    def authorize_url(self, pkce=False):
        # Schwab's confidential-client flow uses Basic auth. PKCE is opt-in only
        # for applications whose registered authorization server supports it.
        self._state = secrets.token_urlsafe(32)
        self._verifier = secrets.token_urlsafe(48)
        self._pkce = pkce
        params = {'response_type': 'code', 'client_id': self.key, 'redirect_uri': self.redirect_uri, 'state': self._state}
        if pkce:
            params |= {'code_challenge_method': 'S256', 'code_challenge': base64.urlsafe_b64encode(hashlib.sha256(self._verifier.encode()).digest()).rstrip(b'=').decode()}
        return 'https://api.schwabapi.com/v1/oauth/authorize?' + urlencode(params)

    async def exchange(self, code, state):
        if not self._state or not secrets.compare_digest(state, self._state):
            raise ValueError('OAuth state mismatch')
        self._state = None
        data = {'grant_type': 'authorization_code', 'code': code, 'redirect_uri': self.redirect_uri}
        if self._pkce:
            data['code_verifier'] = self._verifier
        self._verifier = None
        await self._token(data)

    async def _token(self, data):
        try:
            response = await self.client.post('https://api.schwabapi.com/v1/oauth/token',
                data=data, auth=(self.key, self.secret))
            response.raise_for_status()
            result = response.json()
            self.access_token = result['access_token']
            self.refresh_token = result.get('refresh_token', self.refresh_token)
            self.expires_at = time.monotonic() + int(result['expires_in']) - 30
        except (httpx.HTTPError, KeyError, ValueError):
            raise RuntimeError('Schwab authorization failed; reauthorize in the broker portal') from None
        if self.token_sink:
            await self.token_sink(result)

    async def token(self):
        async with self._lock:
            if time.monotonic() >= self.expires_at:
                if not self.refresh_token:
                    raise ValueError('Schwab authorization required')
                await self._token({'grant_type': 'refresh_token', 'refresh_token': self.refresh_token})
            return self.access_token


class SchwabBroker(BrokerBase):
    def __init__(self, settings, client=None, oauth=None):
        if not settings.live_trading_enabled:
            raise ValueError('Schwab has no configured paper endpoint; live trading is disabled')
        if not settings.schwab_account_hash:
            raise ValueError('Schwab account hash required')
        self.account = settings.schwab_account_hash
        self.client = client or httpx.AsyncClient(timeout=10, trust_env=False)
        self.oauth = oauth or SchwabOAuth(settings.schwab_app_key.get_secret_value(), settings.schwab_app_secret.get_secret_value(),
            settings.schwab_redirect_uri, self.client, settings.schwab_access_token.get_secret_value(), settings.schwab_refresh_token.get_secret_value())
        self._requests = {}

    async def close(self):
        await self.client.aclose()

    async def _request(self, method, path, **kwargs):
        try:
            response = await self.client.request(method, 'https://api.schwabapi.com' + path,
                headers={'Authorization': f'Bearer {await self.oauth.token()}'}, **kwargs)
            response.raise_for_status()
            return response
        except httpx.HTTPError:
            raise RuntimeError('Schwab request failed; reconcile before retrying an order') from None

    async def get_balance(self):
        data = (await self._request('GET', f'/trader/v1/accounts/{self.account}')).json()['securitiesAccount']['currentBalances']
        return min(Decimal(str(data['cashBalance'])), Decimal(str(data.get('availableFunds', data['cashBalance']))))

    async def get_positions(self):
        data = (await self._request('GET', f'/trader/v1/accounts/{self.account}', params={'fields': 'positions'})).json()
        result = []
        for row in data['securitiesAccount'].get('positions', []):
            if row['instrument']['assetType'] != 'OPTION':
                continue
            if row.get('shortQuantity', 0):
                raise ValueError('Short option holdings are unsupported')
            qty = int(row['longQuantity'])
            if not qty:
                continue
            avg = Decimal(str(row['averagePrice']))
            result.append(Position(contract=parse_occ(row['instrument']['symbol']), quantity=qty, average_price=avg,
                mark=Decimal(str(row['marketValue'])) / (qty * 100), stop_price=avg * Decimal('.85')))
        return result

    async def get_option_chain(self, symbol):
        data = (await self._request('GET', '/marketdata/v1/chains', params={'symbol': symbol, 'strategy': 'SINGLE'})).json()
        if data.get('status') not in (None, 'SUCCESS'):
            raise ValueError('Schwab option chain unavailable')
        result = []
        for name in ('callExpDateMap', 'putExpDateMap'):
            for strikes in data.get(name, {}).values():
                for options in strikes.values():
                    for row in options:
                        if row.get('nonStandard') or row.get('multiplier', 100) != 100:
                            continue
                        result.append(OptionQuote(contract=parse_occ(row['symbol']), bid=row['bid'], ask=row['ask'],
                            timestamp=datetime.fromtimestamp(row['quoteTimeInLong'] / 1000, timezone.utc)))
        return result

    def _order(self, row):
        order_id = str(row['orderId'])
        req = self._requests.get(order_id)
        if req is None:
            legs = row['orderLegCollection']
            if len(legs) != 1:
                raise ValueError('Multi-leg orders unsupported')
            leg = legs[0]
            req = OrderRequest(contract=parse_occ(leg['instrument']['symbol']), side='BUY' if leg['instruction'] == 'BUY_TO_OPEN' else 'SELL',
                quantity=int(row['quantity']), limit_price=row['price'], reference_price=row['price'], client_order_id=order_id)
        filled = int(row.get('filledQuantity', 0))
        executions = [leg for activity in row.get('orderActivityCollection', []) for leg in activity.get('executionLegs', [])]
        total = sum((Decimal(str(e['price'])) * Decimal(str(e['quantity'])) for e in executions), Decimal(0))
        price = total / filled if filled and executions else None
        status = row['status']
        mapped = 'FILLED' if status == 'FILLED' else 'CANCELLED' if status in ('CANCELED', 'EXPIRED') else 'REJECTED' if status == 'REJECTED' else 'PARTIAL' if filled else 'PENDING'
        return Order(id=order_id, request=req, status=mapped, filled_quantity=filled, fill_price=price)

    async def place_limit_order(self, request):
        if request.side == 'BUY' and request.limit_price > request.reference_price * Decimal('1.10'):
            raise ValueError('Slippage allowance exceeded')
        payload = {'orderType': 'LIMIT', 'session': 'NORMAL', 'duration': 'DAY', 'orderStrategyType': 'SINGLE',
            'price': str(request.limit_price), 'orderLegCollection': [{'instruction': 'BUY_TO_OPEN' if request.side == 'BUY' else 'SELL_TO_CLOSE',
                'quantity': request.quantity, 'instrument': {'symbol': occ_symbol(request.contract, padded=True), 'assetType': 'OPTION'}}]}
        response = await self._request('POST', f'/trader/v1/accounts/{self.account}/orders', json=payload)
        location = response.headers.get('location')
        if not location:
            raise ValueError('Schwab accepted request without order identifier; reconcile')
        order_id = location.rstrip('/').split('/')[-1]
        self._requests[order_id] = request
        return await self.get_order(order_id)

    async def get_order(self, order_id):
        return self._order((await self._request('GET', f'/trader/v1/accounts/{self.account}/orders/{order_id}')).json())

    async def get_orders(self):
        now = datetime.now(timezone.utc)
        rows = (await self._request('GET', f'/trader/v1/accounts/{self.account}/orders', params={
            'fromEnteredTime': (now - timedelta(days=60)).isoformat(), 'toEnteredTime': now.isoformat(), 'maxResults': 3000})).json()
        return [self._order(row) for row in rows if row['status'] not in ('FILLED', 'CANCELED', 'EXPIRED', 'REJECTED')]

    async def cancel_order(self, order_id):
        await self._request('DELETE', f'/trader/v1/accounts/{self.account}/orders/{order_id}')
        return await self.get_order(order_id)

    async def close_position(self, contract, quantity=None):
        position = next((p for p in await self.get_positions() if p.contract.key == contract.key), None)
        if position is None:
            raise ValueError('Position not found')
        quote = validate_contract(contract, [await self.get_quote(contract)], max_spread=Decimal(1))
        return await self.place_limit_order(OrderRequest(contract=contract, side='SELL', quantity=quantity or position.quantity,
            limit_price=quote.bid, reference_price=quote.bid))
