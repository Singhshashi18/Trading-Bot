# 06: Order Execution Lifecycle, State Machine & Reconciler

**What to build:**
The central orchestrator connecting parsed signals, risk engine validation, broker order submission, automated stop-loss tracking, staged profit trims, and an automated background reconciliation loop (running every 15–30 seconds) that audits local positions against actual broker holdings.

**Blocked by:** 02-hybrid-alert-parser-and-chain-validator, 03-broker-adapter-interface-and-paper-broker, 04-risk-engine-and-circuit-breakers

**Status:** complete

## Technical Specifications

### 1. Position Lifecycle State Machine
```mermaid
stateDiagram-v2
    [*] --> SUBMITTED: Order Placed
    SUBMITTED --> FILLED: Broker Fill Confirmed
    SUBMITTED --> REJECTED: Risk Rejection / Broker Error
    
    FILLED --> TRIMMED_1: Price Hits +10% (Sell 50%)
    TRIMMED_1 --> BREAKEVEN_STOP: Move Stop to Fill Price
    BREAKEVEN_STOP --> TRIMMED_2: Price Hits +20%
    
    FILLED --> STOPPED_OUT: Price Hits -15%
    BREAKEVEN_STOP --> STOPPED_OUT: Price Drops to Entry
    
    FILLED --> CLOSED_MANUAL: User or Lead Says All Out
    TRIMMED_1 --> CLOSED_MANUAL
    TRIMMED_2 --> CLOSED_MANUAL
    
    STOPPED_OUT --> [*]
    CLOSED_MANUAL --> [*]
    REJECTED --> [*]
```

### 2. Follow-Up Action Resolution Logic
- When a `TRIM` signal arrives:
  - Finds active position matching ticker (and contract if specified).
  - Calculates contracts to sell: `ceil(remaining_contracts * trim_pct / 100)`.
  - Submits sell limit/market order to broker.
- When `MOVE_STOP_BREAKEVEN` arrives:
  - Updates position's stop-loss price in DB to match original fill price.
- When `ALL_OUT` arrives:
  - Submits exit order for 100% of remaining contracts.

### 3. Background Reconciliation Loop (`execution/reconciler.py`)
- Executes every 15–30 seconds.
- Queries `broker.get_positions()`.
- Compares with local database `positions`.
- Detects discrepancies (e.g., position closed manually on broker mobile app, order fill delayed).
- Synchronizes database state and emits audit log.

## Acceptance Criteria
- [x] End-to-end execution flow: Signal -> Risk Check -> Broker Order -> DB Record.
- [x] Staged profit taking executes trims at +10% and +20% gains automatically.
- [x] Stop-loss triggers at -15% if price declines.
- [x] Breakeven stop adjustment successfully shifts stop price to entry fill price.
- [x] Reconciliation loop accurately detects out-of-band broker changes within 30s.
- [x] Comprehensive unit tests in `tests/test_order_manager.py` pass.
