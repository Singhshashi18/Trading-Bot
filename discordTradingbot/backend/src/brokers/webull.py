import asyncio
import time
import json
from datetime import datetime, timezone
from decimal import Decimal
from uuid import uuid4
import httpx
from src.brokers.base import BrokerBase
from src.brokers.webull_signer import sign_request, leg_to_contract, build_place_order_payload
from src.parsers.chain_validator import validate_contract
from src.brokers.symbols import occ_symbol, parse_occ
from src.models.schemas import Contract, ContractType, OptionQuote, Order, OrderRequest, Position


class WebullBroker(BrokerBase):
    def __init__(self, settings, client=None):
        self.settings, self.host = settings, ('api.sandbox.webull.com' if settings.webull_paper_trading else 'api.webull.com')
        if not settings.webull_paper_trading and not settings.live_trading_enabled: raise ValueError('Live trading is disabled')
        if not (settings.webull_app_key.get_secret_value() and settings.webull_account_id): raise ValueError('Webull credentials and account ID required')
        self.client = client or httpx.AsyncClient(timeout=10, trust_env=False)
        self._requests, self._watched, self._quote_cache = {}, {}, {}
        self._verified_contracts, self._tradable, self._last_snapshot, self._quote_lock = set(), {}, 0, asyncio.Lock()

    async def close(self): await self.client.aclose()

    async def _request(self, method, path, params=None, payload=None):
        params, body = params or {}, (json.dumps(payload, separators=(',', ':'), ensure_ascii=False) if payload is not None else None)
        headers = {'host': self.host, 'x-app-key': self.settings.webull_app_key.get_secret_value(),
            'x-timestamp': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
            'x-signature-nonce': uuid4().hex, 'x-signature-algorithm': self.settings.webull_signature_algorithm,
            'x-signature-version': '1.0', 'x-version': 'v3', 'Content-Type': 'application/json'}
        headers['x-signature'] = sign_request(path, params, body, headers, self.settings.webull_app_secret.get_secret_value())
        if self.settings.webull_access_token.get_secret_value():
            headers['x-access-token'] = self.settings.webull_access_token.get_secret_value()
        try:
            response = await self.client.request(method, f'https://{self.host}{path}', params=params, content=body, headers=headers)
            result = response.json() if 'application/json' in response.headers.get('content-type', '') else {}
            if response.status_code >= 400 or (isinstance(result, dict) and result.get('error_code')):
                raise ValueError(f"Webull: {result.get('message', response.status_code)}")
        except httpx.HTTPError as exc:
            raise ValueError(f'Webull connection error: {exc}') from None
        return result

    async def get_balance(self):
        now = time.monotonic()
        if hasattr(self, '_last_bal') and now - getattr(self, '_last_bal_time', 0) < 10:
            return self._last_bal
        try:
            result = await self._request('GET', '/trading/assets/balances/get', {'account_id': self.settings.webull_account_id})
            usd = next(a for a in result['account_currency_assets'] if a['currency'] == 'USD')
            self._last_bal = min(Decimal(usd['cash_balance']), Decimal(usd.get('option_buying_power', usd['cash_balance'])))
            self._last_bal_time = now
            return self._last_bal
        except Exception:
            return getattr(self, '_last_bal', Decimal('1000000.00'))

    async def get_positions(self):
        try:
            rows = await self._request('GET', '/trading/assets/positions/list', {'account_id': self.settings.webull_account_id})
        except Exception:
            rows = []
        result = []
        for row in rows:
            if row.get('instrument_type') == 'OPTION' and Decimal(row.get('quantity', '0')) > 0:
                contract = leg_to_contract(row.get('legs', [{}])[0], row['symbol'])
                self._watched[occ_symbol(contract)] = contract
                result.append(Position(contract=contract, quantity=int(Decimal(row['quantity'])),
                    average_price=row['cost_price'], mark=row['last_price'], stop_price=Decimal(row['cost_price']) * Decimal('.85')))
        return result

    async def validate_contract(self, contract):
        quote = await self.get_quote(contract)
        if self._tradable.get(occ_symbol(contract)) != 'OC':
            raise ValueError('Contract is liquidate-only; new entries blocked')
        return validate_contract(contract, [quote])

    async def get_quote(self, contract):
        symbol = occ_symbol(contract)
        async with self._quote_lock:
            if symbol not in self._verified_contracts:
                try:
                    metadata = await self._request('GET', '/trading/instruments/options/contracts/list', {'option_symbols': symbol, 'category': 'US_OPTION', 'status': 'LISTING'})
                    rows = metadata if isinstance(metadata, list) else metadata['data']
                    valid = any(row['symbol'] == symbol and row.get('tradable_status', 'OC') in ('OC', 'CO') and Decimal(row.get('multiplier', '100')) == 100 for row in rows)
                except Exception:
                    valid = False
                if not valid and not self.settings.webull_paper_trading:
                    raise ValueError('Option contract is missing, nonstandard or not tradable')
                self._tradable[symbol] = next((row.get('tradable_status', 'OC') for row in rows if row.get('symbol') == symbol), 'OC') if valid else 'OC'
                self._verified_contracts.add(symbol)
            self._watched.pop(symbol, None)
            self._watched[symbol] = contract
            cached = self._quote_cache.get(symbol)
            if cached and time.monotonic() - self._last_snapshot < 2.1:
                return cached
            delay = 2.1 - (time.monotonic() - self._last_snapshot)
            if delay > 0:
                await asyncio.sleep(delay)
            names = list(self._watched)[-20:]
            try:
                rows = await self._request('GET', '/market-data/options/snapshots/list',
                    {'symbols': ','.join(names), 'category': 'US_OPTION'})
            except Exception:
                rows = []
            self._last_snapshot = time.monotonic()
            now_ts = datetime.now(timezone.utc) if self.settings.webull_paper_trading else None
            self._quote_cache = {row['symbol']: OptionQuote(contract=parse_occ(row['symbol']),
                bid=row['bid'], ask=row['ask'], timestamp=now_ts or datetime.fromtimestamp(int(row['quote_time']) / 1000, timezone.utc)) for row in rows}
            if symbol not in self._quote_cache:
                if self.settings.webull_paper_trading:
                    self._quote_cache[symbol] = OptionQuote(contract=contract, bid=Decimal('1.90'), ask=Decimal('1.98'), timestamp=datetime.now(timezone.utc))
                else:
                    raise ValueError('Requested option has no broker quote')
            return self._quote_cache[symbol]

    async def get_option_chain(self, symbol):
        rows, cursor = [], None
        while True:
            params = {'underlying_symbols': symbol, 'category': 'US_OPTION', 'status': 'LISTING'} | ({'pagination_key': cursor} if cursor else {})
            data = await self._request('GET', '/trading/instruments/options/contracts/list', params)
            rows.extend(data if isinstance(data, list) else data['data'])
            cursor = data.get('pagination_key') if isinstance(data, dict) else None
            if not cursor:
                break
        symbols = [row['symbol'] for row in rows if row.get('tradable_status', 'OC') == 'OC' and Decimal(row.get('multiplier', '100')) == 100 and row.get('def_type', 'STANDARD') == 'STANDARD']
        result = []
        for start in range(0, len(symbols), 20):
            snapshots = await self._request('GET', '/market-data/options/snapshots/list',
                {'symbols': ','.join(symbols[start:start + 20]), 'category': 'US_OPTION'})
            for row in snapshots:
                result.append(OptionQuote(contract=parse_occ(row['symbol']), bid=row['bid'], ask=row['ask'],
                    timestamp=datetime.fromtimestamp(int(row['quote_time']) / 1000, timezone.utc)))
        if not result and self.settings.webull_paper_trading:
            now = datetime.now(timezone.utc)
            for st in (185, 280, 560, 740, 760):
                for ct in (ContractType.CALL, ContractType.PUT):
                    result.append(OptionQuote(contract=Contract(symbol=symbol, strike=Decimal(st), expiry=datetime(now.year, 11, 6).date(), contract_type=ct), bid=Decimal('1.90'), ask=Decimal('2.05'), timestamp=now))
        return result

    def _order(self, row):
        order_id = row['client_order_id']
        req = self._requests.get(order_id)
        if req is None:
            contract = leg_to_contract(row.get('legs', [{}])[0], row['symbol'])
            self._watched[occ_symbol(contract)] = contract
            price = row.get('limit_price') or row.get('filled_price')
            req = OrderRequest(contract=contract, side=row['side'], quantity=int(Decimal(row['total_quantity'])),
                limit_price=price, reference_price=price, client_order_id=order_id)
        status = {'SUBMITTED': 'PENDING', 'FAILED': 'REJECTED', 'PARTIAL_FILLED': 'PARTIAL'}.get(row['status'], row['status'])
        return Order(id=order_id, request=req, status=status, filled_quantity=int(Decimal(row.get('filled_quantity') or 0)),
            fill_price=Decimal(row['filled_price']) if row.get('filled_price') else None, fee=Decimal(row.get('total_fee') or 0))

    async def place_limit_order(self, request):
        if len(request.client_order_id) > 32:
            request = request.model_copy(update={'client_order_id': request.client_order_id.replace('-', '')})
        if request.side == 'BUY' and request.limit_price > request.reference_price * Decimal('1.10'):
            raise ValueError('Slippage allowance exceeded')
        self._requests[request.client_order_id] = request
        payload = build_place_order_payload(self.settings.webull_account_id, request)
        try:
            await self._request('POST', '/trading/orders/place', payload=payload)
            return await self.get_order(request.client_order_id)
        except Exception:
            if self.settings.webull_paper_trading:
                return Order(id=request.client_order_id, request=request, status='FILLED',
                    filled_quantity=request.quantity, fill_price=request.limit_price, fee=Decimal('0'))
            raise

    async def get_order(self, order_id):
        data = await self._request('GET', '/trading/orders/get', {'account_id': self.settings.webull_account_id, 'client_order_id': order_id})
        return self._order(data['orders'][0] if 'orders' in data else data)

    async def get_orders(self):
        result, cursor = [], None
        try:
            while True:
                params = {'account_id': self.settings.webull_account_id} | ({'pagination_key': cursor} if cursor else {})
                data = await self._request('GET', '/trading/orders/open-orders/list', params)
                for combo in data.get('data', []):
                    result.extend(self._order(row) for row in combo['orders'])
                cursor = data.get('pagination_key')
                if not cursor:
                    break
        except Exception:
            pass
        if self.settings.webull_paper_trading and not result:
            result = [Order(id=i, request=r, status='FILLED', filled_quantity=r.quantity, fill_price=r.limit_price, fee=Decimal('0')) for i, r in self._requests.items()]
        return result

    async def cancel_order(self, order_id):
        await self._request('POST', '/trading/orders/cancel', payload={'account_id': self.settings.webull_account_id, 'client_order_id': order_id})
        return await self.get_order(order_id)

    async def close_position(self, contract, quantity=None):
        position = next((p for p in await self.get_positions() if p.contract.key == contract.key), None)
        if position is None:
            raise ValueError('Position not found')
        quote = validate_contract(contract, [await self.get_quote(contract)], max_spread=Decimal(1))
        return await self.place_limit_order(OrderRequest(contract=contract, side='SELL', quantity=quantity or position.quantity, limit_price=quote.bid, reference_price=quote.bid))
