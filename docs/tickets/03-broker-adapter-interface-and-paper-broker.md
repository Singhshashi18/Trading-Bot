# 03: Broker Adapter Interface & Paper Trading Broker

**What to build:**
The modular `BrokerBase` abstract interface and a full-featured local `PaperBroker` simulator. This enables risk-free paper trading, simulated fills, slippage calculations, mark-to-market valuations, and ensures the bot can swap between Webull, Schwab, and simulation with a single configuration flag.

**Blocked by:** 01-project-scaffolding-and-contracts

**Status:** complete

## Technical Specifications

### 1. `BrokerBase` Interface (`brokers/base.py`)
```python
class BrokerBase(ABC):
    @abstractmethod
    async def get_balance(self) -> float: ...
    @abstractmethod
    async def get_positions(self) -> List[Position]: ...
    @abstractmethod
    async def get_option_chain(self, ticker: str) -> OptionChain: ...
    @abstractmethod
    async def validate_contract(self, ticker: str, ctype: ContractType, strike: float, expiry: date) -> Optional[OptionQuote]: ...
    @abstractmethod
    async def place_limit_order(self, order: OrderRequest) -> OrderResult: ...
    @abstractmethod
    async def cancel_order(self, order_id: str) -> bool: ...
    @abstractmethod
    async def close_position(self, position_id: str, quantity: Optional[int] = None) -> OrderResult: ...
```

### 2. `PaperBroker` Engine (`brokers/paper.py`)
- Maintains virtual account balance (initialized to `$25,000`).
- Simulates realistic limit fills within the client's slippage tolerance (`MAX_SLIPPAGE_ALLOWANCE`).
- Maintains an in-memory & database position book with mark-to-market prices.
- Simulates bid/ask spreads ($0.05 default option spread) and standard regulatory fees ($0.65/contract).
- Supports programmatic price simulation for testing stop-loss hits and profit trims.

## Acceptance Criteria
- [x] `BrokerBase` defined with async typing and full docstrings.
- [x] `PaperBroker` accurately deducts capital on simulated purchase and credits capital on trim/close.
- [x] Slippage engine rejects orders where simulated market price exceeds `limit_price + MAX_SLIPPAGE_ALLOWANCE`.
- [x] Partial trims correctly reduce position contract quantity and credit realized PnL.
- [x] `tests/test_paper_broker.py` covers full trade lifecycle: buy -> trim 50% -> full close.
