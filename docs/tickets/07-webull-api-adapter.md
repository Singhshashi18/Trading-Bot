# 07: Webull Open API Broker Adapter

**What to build:**
A production-grade implementation of `BrokerBase` using the official Webull Open API (Python SDK & REST endpoints). Handles API authentication with HMAC-SHA256 signature signing, options chain retrieval, contract validation, limit order submission, order status polling, and account balance synchronization.

**Blocked by:** 03-broker-adapter-interface-and-paper-broker, 06-order-execution-state-machine

**Status:** complete

## Technical Specifications

### 1. Webull Open API Integration (`brokers/webull.py`)
- Official documentation: Webull OpenAPI Developer Portal.
- Authentication:
  - App Key & App Secret.
  - HMAC-SHA256 request signing with timestamp header and nonce.
- Account ID binding (targets Deshann's designated trading account).
- Paper Trading Mode:
  - Supports Webull's simulated trading endpoints when `WEBULL_PAPER_TRADING=true`.
  - Seamlessly toggles to live trading when set to `false`.

### 2. Core Capabilities
- `get_balance()`: Returns cash balance and total liquidated portfolio value.
- `get_positions()`: Fetches open options contracts with current market price and cost basis.
- `get_option_chain(ticker)`: Retrieves active strikes and expiration dates for underlying ticker.
- `validate_contract(ticker, ctype, strike, expiry)`: Verifies contract symbol existence and fetches real-time bid/ask quotes.
- `place_limit_order(order)`: Places limit buy/sell order with configurable slippage allowance.
- `cancel_order(order_id)`: Cancels pending order if not filled within timeout window.

## Acceptance Criteria
- [x] Correctly signs all requests using Webull HMAC-SHA256 authentication protocol.
- [x] Queries live options chains and resolves standard OCC option symbols.
- [x] Places limit orders with price buffer capped at `MAX_SLIPPAGE_ALLOWANCE`.
- [x] Handles Webull API rate limits with exponential backoff retry logic.
- [x] Mocked integration tests verify all endpoints without requiring live credentials.
