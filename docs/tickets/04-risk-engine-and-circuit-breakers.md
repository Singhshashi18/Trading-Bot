# 04: Risk Management Engine & Circuit Breakers

**What to build:**
The primary capital preservation layer enforcing Deshann's exact trading rules: maximum $5,000 position sizing, 15% stop-loss calculation, 10% and 20% staged profit targets, a hard $1,000 daily loss circuit breaker with automated pause, a $1,000 daily profit milestone tracker, maximum 4 concurrent open positions, and duplicate order prevention.

**Blocked by:** 01-project-scaffolding-and-contracts, 03-broker-adapter-interface-and-paper-broker

**Status:** complete

## Technical Specifications

### 1. Position Sizing Formula
```python
def calculate_position_size(account_balance: float, option_ask_price: float, max_cap: float = 5000.0) -> int:
    """
    Max dollar allocation = min(account_balance * 0.20, max_cap, 5000.0)
    Contract cost = option_ask_price * 100
    Quantity = floor(max_dollar_allocation / contract_cost)
    Returns: contract count (or 0 if insufficient capital)
    """
```

### 2. Circuit Breakers (`risk/risk_manager.py`)
- **Daily Loss Circuit Breaker**:
  - `total_daily_pnl = sum(realized_pnl_today) + sum(unrealized_pnl_open_positions)`
  - If `total_daily_pnl <= -$1,000.00`:
    - Switch bot state to `PAUSED_CIRCUIT_BREAKER`.
    - Reject all new entry signals.
    - Post high-priority alert to Discord log webhook.
    - Requires manual user reset or auto-resets at next market open (09:30 AM EST).
- **Daily Profit Milestone Tracker**:
  - If `total_daily_pnl >= +$1,000.00`:
    - Dispatches milestone notification.
- **Max Open Positions**:
  - Rejects new entries if `active_positions_count >= MAX_OPEN_POSITIONS` (default 4).
- **Duplicate Signal Guard**:
  - Computes fingerprint: `sha256(ticker + contract_type + strike + expiry)`.
  - Rejects duplicate signal if identical position was entered within `DUPLICATE_COOLDOWN_SECONDS` (300s).

## Acceptance Criteria
- [x] Position sizer caps trade cost strictly at <= $5,000.
- [x] 15% stop-loss price calculated automatically for every order: `entry_price * 0.85`.
- [x] Staged profit targets calculated: `entry_price * 1.10` (Target 1) and `entry_price * 1.20` (Target 2).
- [x] Daily loss circuit breaker trips at -$1,000 and immediately rejects incoming orders.
- [x] 4-position ceiling prevents overleveraging.
- [x] Duplicate order prevention rejects repeated alerts.
- [x] Unit tests in `tests/test_risk_manager.py` test all boundary conditions.
