import asyncio
from decimal import Decimal
from src.brokers.base import BrokerBase
from src.parsers.chain_validator import validate_contract
from src.models.schemas import Contract, OptionQuote, Order, OrderRequest, Position

MAX_SLIPPAGE_ALLOWANCE = Decimal('.10')


class PaperBroker(BrokerBase):
    """Quote-driven simulator. Never fabricates option-chain market data."""
    def __init__(self, balance=Decimal('25000'), fee_per_contract=Decimal('.03')):
        self.cash = Decimal(balance)
        self.fee_per_contract = Decimal(fee_per_contract)
        self.realized_pnl = Decimal('0')
        self._positions = {}
        self._quotes = {}
        self._orders = {}
        self._lock = asyncio.Lock()

    async def get_balance(self):
        return self.cash

    async def get_positions(self):
        return [p.model_copy(deep=True) for p in self._positions.values()]

    async def get_option_chain(self, symbol):
        return [q.model_copy(deep=True) for q in self._quotes.values() if q.contract.symbol == symbol]

    async def get_orders(self):
        return [o.model_copy(deep=True) for o in self._orders.values()]

    async def get_order(self, order_id):
        order = self._orders.get(order_id)
        if order is None:
            raise ValueError('Order not found')
        return order.model_copy(deep=True)

    async def update_quote(self, quote: OptionQuote):
        async with self._lock:
            self._quotes[quote.contract.key] = quote
            position = self._positions.get(quote.contract.key)
            if position:
                position.mark = quote.bid
            for order in self._orders.values():
                if order.status == 'PENDING' and order.request.contract.key == quote.contract.key:
                    self._try_fill(order, quote)

    def _try_fill(self, order, quote):
        request = order.request
        is_stop = getattr(request, 'order_type', 'LIMIT') == 'STOP_LOSS'
        if is_stop:
            trigger = request.stop_price if request.stop_price is not None else request.limit_price
            if request.side != 'SELL' or quote.bid > trigger:
                return
            price = quote.bid
        else:
            price = quote.ask if request.side == 'BUY' else quote.bid
            if (request.side == 'BUY' and price > request.limit_price) or (request.side == 'SELL' and price < request.limit_price):
                return
            if (request.side == 'BUY' and price > request.reference_price * (1 + MAX_SLIPPAGE_ALLOWANCE)) or (request.side == 'SELL' and price < request.reference_price * (1 - MAX_SLIPPAGE_ALLOWANCE)):
                order.status = 'REJECTED'
                return
        value = price * request.quantity * 100
        fee = self.fee_per_contract * request.quantity
        position = self._positions.get(request.contract.key)
        if request.side == 'BUY':
            if value + fee > self.cash:
                order.status = 'REJECTED'
                return
            self.cash -= value + fee
            self.realized_pnl -= fee
            if position:
                total = position.quantity + request.quantity
                position.average_price = (position.average_price * position.quantity + price * request.quantity) / total
                position.quantity = total
                position.mark = quote.bid
            else:
                self._positions[request.contract.key] = Position(contract=request.contract, quantity=request.quantity,
                    average_price=price, mark=quote.bid, stop_price=price * Decimal('.85'))
        else:
            if position is None or position.quantity < request.quantity:
                order.status = 'REJECTED'
                return
            self.cash += value - fee
            self.realized_pnl += (price - position.average_price) * request.quantity * 100 - fee
            position.quantity -= request.quantity
            if position.quantity == 0:
                del self._positions[request.contract.key]
        order.status = 'FILLED'
        order.filled_quantity = request.quantity
        order.fill_price = price
        order.fee = fee

    async def place_limit_order(self, request):
        async with self._lock:
            if request.client_order_id in self._orders:
                prior = self._orders[request.client_order_id]
                if prior.request != request:
                    raise ValueError('Client order ID reused with different payload')
                return prior.model_copy(deep=True)
            # Validate before accepting; no fills on stale/unknown quotes.
            quote = validate_contract(request.contract, [await self.get_quote(request.contract)], max_spread=Decimal(1) if request.side == 'SELL' else Decimal('.20'))
            order = Order(id=request.client_order_id, request=request, status='PENDING')
            self._orders[order.id] = order
            self._try_fill(order, quote)
            return order.model_copy(deep=True)

    async def place_stop_order(self, contract: Contract, quantity: int, stop_price: Decimal, client_order_id: str | None = None):
        from uuid import uuid4
        cid = client_order_id or str(uuid4()).replace('-', '')[:32]
        request = OrderRequest(
            contract=contract, side='SELL', quantity=quantity,
            limit_price=stop_price, reference_price=stop_price, client_order_id=cid,
            order_type='STOP_LOSS', stop_price=stop_price,
        )
        async with self._lock:
            if cid in self._orders:
                return self._orders[cid].model_copy(deep=True)
            quote = self._quotes.get(contract.key)
            order = Order(id=cid, request=request, status='PENDING')
            self._orders[order.id] = order
            if quote:
                self._try_fill(order, quote)
            return order.model_copy(deep=True)

    async def cancel_order(self, order_id):
        async with self._lock:
            order = self._orders.get(order_id)
            if order is None:
                raise ValueError('Order not found')
            if order.status in ('PENDING', 'PARTIAL'):
                order.status = 'CANCELLED'
            return order.model_copy(deep=True)

    async def close_position(self, contract: Contract, quantity=None):
        position = self._positions.get(contract.key)
        if position is None:
            raise ValueError('Position not found')
        quote = validate_contract(contract, [await self.get_quote(contract)], max_spread=Decimal(1))
        if quote.bid <= 0:
            raise ValueError('No executable bid')
        return await self.place_limit_order(OrderRequest(contract=contract, side='SELL',
            quantity=position.quantity if quantity is None else quantity,
            limit_price=quote.bid, reference_price=quote.bid))
