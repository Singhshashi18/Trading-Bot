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

    async def validate_contract(self, contract: Contract) -> OptionQuote:
        return validate_contract(contract, await self.get_option_chain(contract.symbol))

    @abstractmethod
    async def place_limit_order(self, request: OrderRequest) -> Order:
        raise NotImplementedError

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
