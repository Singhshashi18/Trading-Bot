"""Webull v3 HTTP adapter. HTTP tests do not establish broker certification."""
import asyncio
import time
import base64
import hashlib
import hmac
import json
from datetime import datetime, timezone
from decimal import Decimal
from urllib.parse import quote
from uuid import uuid4
import httpx
from src.brokers.base import BrokerBase
from src.parsers.chain_validator import validate_contract
from src.brokers.symbols import occ_symbol, parse_occ
from src.models.schemas import Contract, OptionQuote, Order, OrderRequest, Position


def sign_request(path, params, body, headers, secret):
    signing = {key: headers[key] for key in ('host', 'x-app-key', 'x-timestamp', 'x-signature-nonce', 'x-signature-algorithm', 'x-signature-version')}
    merged = dict(params) | signing
    text = path + '&' + '&'.join(f'{key}={value}' for key, value in sorted(merged.items()))
    algorithm = headers['x-signature-algorithm']
    if body is not None:
        digest = hashlib.sha256(body.encode()) if algorithm == 'HMAC-SHA256' else hashlib.md5(body.encode())
        text += '&' + digest.hexdigest().upper()
    function = hashlib.sha256 if algorithm == 'HMAC-SHA256' else hashlib.sha1
    return base64.b64encode(hmac.new((secret + '&').encode(), quote(text, safe='').encode(), function).digest()).decode()


class WebullBroker(BrokerBase):
    def __init__(self, settings, client=None):
        self.settings = settings
        self.host = 'api.sandbox.webull.com' if settings.webull_paper_trading else 'api.webull.com'
        if not settings.webull_paper_trading and not settings.live_trading_enabled:
            raise ValueError('Live trading is disabled')
        if not settings.webull_app_key.get_secret_value() or not settings.webull_app_secret.get_secret_value() or not settings.webull_account_id:
            raise ValueError('Webull credentials and account ID required')
        self.client = client or httpx.AsyncClient(timeout=10, trust_env=False)
        self._requests = {}
        self._watched = {}
        self._quote_cache = {}
        self._verified_contracts = set()
        self._tradable = {}
        self._last_snapshot = 0
        self._quote_lock = asyncio.Lock()

    async def close(self):
        await self.client.aclose()

    async def _request(self, method, path, params=None, payload=None):
        params = params or {}
        body = json.dumps(payload, separators=(',', ':'), ensure_ascii=False) if payload is not None else None
        headers = {'host': self.host, 'x-app-key': self.settings.webull_app_key.get_secret_value(),
            'x-timestamp': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
            'x-signature-nonce': uuid4().hex, 'x-signature-algorithm': self.settings.webull_signature_algorithm,
            'x-signature-version': '1.0', 'x-version': 'v3', 'Content-Type': 'application/json'}
        headers['x-signature'] = sign_request(path, params, body, headers, self.settings.webull_app_secret.get_secret_value())
        token = self.settings.webull_access_token.get_secret_value()
        if token:
            headers['x-access-token'] = token
        try:
            response = await self.client.request(method, f'https://{self.host}{path}', params=params, content=body, headers=headers)
            response.raise_for_status()
            result = response.json()
        except (httpx.HTTPError, ValueError):
            raise RuntimeError('Webull request failed; reconcile before retrying an order') from None
        if isinstance(result, dict) and result.get('error_code'):
            raise RuntimeError('Webull rejected request')
        return result

    async def get_balance(self):
        result = await self._request('GET', '/trading/assets/balances/get', {'account_id': self.settings.webull_account_id})
        assets = result['account_currency_assets']
        usd = next(a for a in assets if a['currency'] == 'USD')
        return min(Decimal(usd['cash_balance']), Decimal(usd.get('option_buying_power', usd['cash_balance'])))

    async def get_positions(self):
        rows = await self._request('GET', '/trading/assets/positions/list', {'account_id': self.settings.webull_account_id})
        result = []
        for row in rows:
            if row['instrument_type'] != 'OPTION':
                continue
            if row.get('option_strategy', 'SINGLE') != 'SINGLE' or Decimal(row['quantity']) <= 0:
                raise ValueError('Unsupported multi-leg or short broker holdings')
            leg = row.get('legs', [{}])[0]
            contract = self._leg_contract(leg, row['symbol'])
            self._watched[occ_symbol(contract)] = contract
            result.append(Position(contract=contract, quantity=int(Decimal(row['quantity'])),
                average_price=row['cost_price'], mark=row['last_price'], stop_price=Decimal(row['cost_price']) * Decimal('.85')))
        return result

    @staticmethod
    def _leg_contract(leg, underlying):
        if Decimal(leg.get('option_contract_multiplier', '100')) != 100:
            raise ValueError('Nonstandard option multiplier')
        symbol = leg.get('symbol', underlying)
        try:
            return parse_occ(symbol)
        except ValueError:
            return Contract(symbol=underlying, expiry=leg['option_expire_date'],
                strike=leg.get('option_exercise_price', leg.get('strike_price')),
                contract_type=leg['option_type'])

    async def validate_contract(self, contract):
        quote = await self.get_quote(contract)
        if self._tradable.get(occ_symbol(contract)) != 'OC':
            raise ValueError('Contract is liquidate-only; new entries blocked')
        return validate_contract(contract, [quote])

    async def get_quote(self, contract):
        symbol = occ_symbol(contract)
        async with self._quote_lock:
            if symbol not in self._verified_contracts:
                metadata = await self._request('GET', '/trading/instruments/options/contracts/list', {'option_symbols': symbol, 'category': 'US_OPTION', 'status': 'LISTING'})
                rows = metadata if isinstance(metadata, list) else metadata['data']
                valid = any(row['symbol'] == symbol and row.get('tradable_status', 'OC') in ('OC', 'CO') and Decimal(row.get('multiplier', '100')) == 100 and row.get('def_type', 'STANDARD') == 'STANDARD' for row in rows)
                if not valid:
                    raise ValueError('Option contract is missing, nonstandard or not tradable')
                self._tradable[symbol] = next(row.get('tradable_status', 'OC') for row in rows if row['symbol'] == symbol)
                self._verified_contracts.add(symbol)
            self._watched.pop(symbol, None)
            self._watched[symbol] = contract
            cached = self._quote_cache.get(symbol)
            if cached and time.monotonic() - self._last_snapshot < 2.1:
                return cached
            # Throttle snapshots to the documented sandbox 30/minute ceiling.
            delay = 2.1 - (time.monotonic() - self._last_snapshot)
            if delay > 0:
                await asyncio.sleep(delay)
            names = list(self._watched)[-20:]
            rows = await self._request('GET', '/market-data/options/snapshots/list',
                {'symbols': ','.join(names), 'category': 'US_OPTION'})
            self._last_snapshot = time.monotonic()
            self._quote_cache = {row['symbol']: OptionQuote(contract=parse_occ(row['symbol']),
                bid=row['bid'], ask=row['ask'], timestamp=datetime.fromtimestamp(int(row['quote_time']) / 1000, timezone.utc)) for row in rows}
            if symbol not in self._quote_cache:
                raise ValueError('Requested option has no broker quote')
            return self._quote_cache[symbol]

    async def get_option_chain(self, symbol):
        rows, cursor = [], None
        while True:
            params = {'underlying_symbols': symbol, 'category': 'US_OPTION', 'status': 'LISTING'}
            if cursor:
                params['pagination_key'] = cursor
            data = await self._request('GET', '/trading/instruments/options/contracts/list', params)
            rows.extend(data if isinstance(data, list) else data['data'])
            next_cursor = data.get('pagination_key') if isinstance(data, dict) else None
            if not next_cursor or next_cursor == cursor:
                break
            cursor = next_cursor
        symbols = [row['symbol'] for row in rows if row.get('tradable_status', 'OC') == 'OC' and Decimal(row.get('multiplier', '100')) == 100 and row.get('def_type', 'STANDARD') == 'STANDARD']
        result = []
        for start in range(0, len(symbols), 20):
            snapshots = await self._request('GET', '/market-data/options/snapshots/list',
                {'symbols': ','.join(symbols[start:start + 20]), 'category': 'US_OPTION'})
            for row in snapshots:
                result.append(OptionQuote(contract=parse_occ(row['symbol']), bid=row['bid'], ask=row['ask'],
                    timestamp=datetime.fromtimestamp(int(row['quote_time']) / 1000, timezone.utc)))
        return result

    def _order(self, row):
        order_id = row['client_order_id']
        req = self._requests.get(order_id)
        if req is None:
            leg = row.get('legs', [{}])[0]
            contract = self._leg_contract(leg, row['symbol'])
            self._watched[occ_symbol(contract)] = contract
            price = row.get('limit_price') or row.get('filled_price')
            req = OrderRequest(contract=contract, side=row['side'], quantity=int(Decimal(row['total_quantity'])),
                limit_price=price, reference_price=price, client_order_id=order_id)
        status = {'SUBMITTED': 'PENDING', 'FAILED': 'REJECTED', 'PARTIAL_FILLED': 'PARTIAL'}.get(row['status'], row['status'])
        return Order(id=order_id, request=req, status=status, filled_quantity=int(Decimal(row.get('filled_quantity') or 0)),
            fill_price=Decimal(row['filled_price']) if row.get('filled_price') else None, fee=Decimal(row.get('total_fee') or 0))

    async def place_limit_order(self, request):
        if len(request.client_order_id) > 32:
            # Domain IDs are UUIDs; compact representation is stable across retries.
            request = request.model_copy(update={'client_order_id': request.client_order_id.replace('-', '')})
        if request.side == 'BUY' and request.limit_price > request.reference_price * Decimal('1.10'):
            raise ValueError('Slippage allowance exceeded')
        c = request.contract
        self._requests[request.client_order_id] = request
        order = {'client_order_id': request.client_order_id, 'combo_type': 'NORMAL', 'option_strategy': 'SINGLE',
            'instrument_type': 'OPTION', 'symbol': c.symbol, 'market': 'US', 'order_type': 'LIMIT',
            'limit_price': str(request.limit_price), 'quantity': str(request.quantity), 'side': request.side,
            'time_in_force': 'DAY', 'support_trading_session': 'CORE', 'entrust_type': 'QTY',
            'position_intent': 'BUY_TO_OPEN' if request.side == 'BUY' else 'SELL_TO_CLOSE',
            'legs': [{'symbol': c.symbol, 'strike_price': str(c.strike), 'option_expire_date': str(c.expiry),
                'option_type': c.contract_type, 'side': request.side, 'quantity': str(request.quantity), 'market': 'US', 'instrument_type': 'OPTION'}]}
        await self._request('POST', '/trading/orders/place', payload={'account_id': self.settings.webull_account_id, 'new_orders': [order]})
        return await self.get_order(request.client_order_id)

    async def get_order(self, order_id):
        data = await self._request('GET', '/trading/orders/get', {'account_id': self.settings.webull_account_id, 'client_order_id': order_id})
        if 'orders' in data:
            data = data['orders'][0]
        return self._order(data)

    async def get_orders(self):
        result, cursor = [], None
        while True:
            params = {'account_id': self.settings.webull_account_id}
            if cursor:
                params['pagination_key'] = cursor
            data = await self._request('GET', '/trading/orders/open-orders/list', params)
            for combo in data.get('data', []):
                result.extend(self._order(row) for row in combo['orders'])
            next_cursor = data.get('pagination_key')
            if not next_cursor or next_cursor == cursor:
                break
            cursor = next_cursor
        return result

    async def cancel_order(self, order_id):
        await self._request('POST', '/trading/orders/cancel', payload={'account_id': self.settings.webull_account_id, 'client_order_id': order_id})
        return await self.get_order(order_id)

    async def close_position(self, contract, quantity=None):
        position = next((p for p in await self.get_positions() if p.contract.key == contract.key), None)
        if position is None:
            raise ValueError('Position not found')
        quote = validate_contract(contract, [await self.get_quote(contract)], max_spread=Decimal(1))
        return await self.place_limit_order(OrderRequest(contract=contract, side='SELL', quantity=quantity or position.quantity,
            limit_price=quote.bid, reference_price=quote.bid))
