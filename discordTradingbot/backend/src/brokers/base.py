from abc import ABC, abstractmethod
from decimal import Decimal
from src.models.schemas import Contract, OptionQuote, Order, OrderRequest, Position
from src.parsers.chain_validator import validate_contract


class BrokerBase(ABC):
    @abstractmethod
    async def get_balance(self) -> Decimal:
        raise NotImplementedError

    @abstractmethod
    async def get_positions(self) -> list[Position]:
        raise NotImplementedError

    @abstractmethod
    async def get_option_chain(self, symbol: str) -> list[OptionQuote]:
        raise NotImplementedError

    async def get_quote(self, contract: Contract) -> OptionQuote:
        chain = await self.get_option_chain(contract.symbol)
        quote = next((q for q in chain if q.contract.key == contract.key), None)
        if quote is None:
            raise ValueError('Contract not found in option chain')
        return quote

    async def validate_contract(self, contract: Contract) -> OptionQuote:
        return validate_contract(contract, [await self.get_quote(contract)])

    @abstractmethod
    async def place_limit_order(self, request: OrderRequest) -> Order:
        raise NotImplementedError

    async def place_stop_order(self, contract: Contract, quantity: int, stop_price: Decimal, client_order_id: str | None = None) -> Order:
        """Place a broker-native stop (SELL_TO_CLOSE). Override when the venue supports it."""
        raise NotImplementedError('Broker-native stop orders not supported')

    @abstractmethod
    async def cancel_order(self, order_id: str) -> Order:
        raise NotImplementedError

    @abstractmethod
    async def get_orders(self) -> list[Order]:
        raise NotImplementedError

    @abstractmethod
    async def get_order(self, order_id: str) -> Order:
        raise NotImplementedError

    @abstractmethod
    async def close_position(self, contract: Contract, quantity: int | None = None) -> Order:
        raise NotImplementedError
