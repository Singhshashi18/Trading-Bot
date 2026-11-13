# 02: Hybrid Alert Parser & Option Chain Validator

**What to build:**
A high-accuracy, low-latency hybrid alert parsing pipeline. High-speed regex rules parse standard signals instantly with 0ms latency and $0 cost. Unstructured or conversational messages fall back to OpenAI (`gpt-4o-mini`) Structured Outputs. The extracted signal is then validated against live broker option chain quotes (verifying strike existence, expiration match, and bid/ask liquidity) before advancing to execution.

**Blocked by:** 01-project-scaffolding-and-contracts

**Status:** complete

## Technical Specifications

### 1. Hybrid Parser Pipeline
```
Raw Message 
  │
  ├──► [Step 1: Noise Filter] ──► Casual chat? (e.g. "gm guys", "let's go") ──► DISCARD
  │
  ├──► [Step 2: Regex Engine] ──► Standard pattern match? ──► EXTRACT SIGNAL (0ms)
  │                                     │ (No match)
  │                                     ▼
  └──► [Step 3: OpenAI LLM]   ──► gpt-4o-mini Structured JSON ──► EXTRACT SIGNAL
                                        │
                                        ▼
                               [Step 4: Option Chain Validator]
                                 - Verify contract exists on chain
                                 - Check bid/ask spread <= threshold
                                 - Return validated market contract
```

### 2. Supported Alert Patterns
1. **Initial Entries (Calls / Puts)**:
   - "BTO SPY 505C 11/06 @ 2.45"
   - "TSLA 215 Puts 11/15 entry around 3.10 sl 15%"
   - "NVDA 140c this week at 1.85"
   - "Entered QQQ 490 puts 11/20 @ 2.20"
2. **Follow-ups**:
   - `TRIM`: "Trim 50% here", "Trim 1/3 at +20%", "Taking profit 25%"
   - `RELOAD`: "Reloading SPY 505C here at 2.10", "Adding to position"
   - `MOVE_STOP_BREAKEVEN`: "Stops to BE", "Moving stop to breakeven", "Risk free now"
   - `TRAILING_STOP`: "Trail stops at 2.80", "Stop moved to 3.00"
   - `ALL_OUT`: "All out SPY", "Closed TSLA puts", "Exit all contracts"

### 3. Option Chain Validator (`chain_validator.py`)
- Cross-references:
  - Is `strike` listed on the broker's chain for the given `expiry`?
  - Is market open / quotes available?
  - Does bid/ask spread exceed maximum allowable threshold (e.g. spread > 20% of premium)?

## Acceptance Criteria
- [x] Regex rule engine handles standard alert syntaxes instantly without API latency.
- [x] OpenAI fallback correctly populates Pydantic `TradeSignal` using JSON schema enforcement.
- [x] Follow-up alerts properly extract action type, target percentage, and associated ticker.
- [x] Option chain validator flags non-existent contracts or illiquid spreads.
- [x] Comprehensive test suite in `tests/test_parsers.py` passes 100% on at least 25 synthetic and sample alert scenarios.

