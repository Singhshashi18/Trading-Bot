# 11: Alert Replay Test Harness & Paper Trading Verification Suite

**What to build:**
An automated end-to-end replay test harness (`scripts/replay_alerts.py`) that loads the client's 20–30 sample Discord alerts from a JSON/text fixture and runs them through the entire system (Regex/AI Parser -> Option Chain Validator -> Risk Engine -> Paper Broker -> State Machine -> Notifications). It verifies parser accuracy, risk enforcement, position tracking, and circuit breaker behavior.

**Blocked by:** 05-discord-gateway-listener, 06-order-execution-state-machine, 10-frontend-dashboard-monitoring-and-controls

**Status:** complete

## Technical Specifications

### 1. Test Harness Architecture (`scripts/replay_alerts.py`)
- Reads test fixtures (`tests/fixtures/sample_alerts.json`).
- Replays signals with configurable delays (e.g. 100ms or real-time simulation).
- Evaluates:
  1. **Parser Precision**: Asserts extracted ticker, strike, expiry, and type match expected ground truth.
  2. **Follow-up Handling**: Asserts that `TRIM` properly scales out open contracts and `MOVE_STOP_BREAKEVEN` adjusts stop price.
  3. **Risk Protection**: Injects an oversized order ($10,000) and asserts rejection; injects rapid duplicates and asserts deduplication.
  4. **Circuit Breaker Stress Test**: Simulates 3 consecutive losing trades totaling -$1,050 and verifies the bot immediately switches to `PAUSED_CIRCUIT_BREAKER` and blocks subsequent trades.

### 2. Verification Report
- Outputs a formatted terminal table and HTML test artifact detailing:
  - Total Alerts Tested
  - Parser Extraction Success Rate (Target: 100%)
  - Risk Enforcements Triggered
  - Final Simulated Balance & Realized PnL
  - Circuit Breaker Tripped Status

## Acceptance Criteria
- [x] Test harness runs via single CLI command: `python scripts/replay_alerts.py`.
- [x] 100% extraction accuracy achieved on all sample alerts.
- [x] Staged trims (10% / 20%) and breakeven adjustments successfully verified.
- [x] Circuit breaker successfully halts trading when simulated loss reaches -$1,000.
- [x] Verification summary artifact generated and saved to `docs/TEST_REPORT.md`.
