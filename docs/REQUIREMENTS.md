# Project Requirements & Scope: Custom Options Alert Automation System

## 1. Executive Summary & Client Context
- **Client**: Deshann Jackson
- **Developer**: Atul Kumar
- **Platform**: Upwork (Hourly Contract, $30/hr, initial milestone approved)
- **Primary Goal**: Fully automated options-trading system that listens to live trade alert messages in a designated Discord channel, uses OpenAI (structured JSON extraction) to parse and validate trade signals, and automatically executes orders on the client's brokerage account (Webull / Charles Schwab Thinkorswim) via official APIs according to strict client-defined risk management rules.

---

## 2. Core Functional Requirements

### 2.1 Discord Alert Monitoring
- Listen to designated Discord channel(s) in real-time using Discord Bot / Gateway websocket.
- Support isolated staging / development on a private Discord test server.
- Immediate message deduplication to prevent duplicate triggers from edited or re-posted alerts.
- Ignore chit-chat, discussions, and off-topic messages using keyword pre-filtering before invoking LLM parsing.

### 2.2 AI-Powered Alert Parsing & Normalization
- **OpenAI Extraction Engine**: Extract structured JSON payload from natural language alerts.
- **Initial Entry Signals**:
  - `underlying`: Ticker symbol (e.g. `SPY`, `TSLA`, `NVDA`, `QQQ`).
  - `contract_type`: `CALL` or `PUT`.
  - `strike_price`: Strike value (numeric, e.g. `500`, `215.5`).
  - `expiration_date`: Standardized expiration date (`YYYY-MM-DD` or 0DTE / weekly relative date).
  - `entry_price`: Stated fill / limit price.
  - `order_type`: Limit order (with configurable slippage allowance).
- **Follow-up Action Signals**:
  - `TRIM`: Partial profit taking (e.g., close 25%, 33%, or 50% of open contracts).
  - `RELOAD`: Adding contracts to an existing winning or configured position.
  - `MOVE_STOP_BREAKEVEN`: Move stop-loss price to the original entry fill price.
  - `TRAILING_STOP`: Adjust stop-loss upward as the option price advances.
  - `ALL_OUT` / `CLOSE`: Immediate full exit of the position at market/limit.
- **Pre-execution Option Chain Validation**:
  - Cross-reference extracted ticker, strike, expiry, and option type against real-time broker option chain data before placing an order.
  - Reject order if strike/expiry does not exist or liquidity/spread exceeds threshold.

### 2.3 Trading & Risk Rules (Client Specifications)
| Parameter | Setting | Description |
| :--- | :--- | :--- |
| **Simulated Starting Balance** | $25,000 | Paper-trading initial account size |
| **Max Position Size** | $5,000 | Maximum capital allocated per single options trade |
| **Profit Targets** | 10% – 20% | Staged take-profit triggers (e.g., trim at +10%, trim at +20%) |
| **Stop-Loss** | 15% | Hard stop-loss below fill price (or dynamic move to breakeven) |
| **Daily Loss Limit** | $1,000 | Circuit breaker: automatically stops all new entries if daily PnL <= -$1,000 |
| **Daily Profit Target** | $1,000 | Soft target / alert when daily target is hit |
| **Instruments** | Options (Calls & Puts) | Equity and Index options |
| **Concurrent Positions** | Multi-position | Ability to hold and track multiple independent trades |
| **Order Execution Type** | Limit Order | Placed with safety price allowance (slippage cap) above alert price |

### 2.4 Broker Integration & Architecture
- **Multi-Broker Adapter Pattern**:
  - Abstract `BrokerBase` interface exposing standard methods: `get_account_balance()`, `get_positions()`, `get_option_chain()`, `place_order()`, `cancel_order()`, `get_order_status()`.
  - **Webull Adapter**: Primary focus for Phase 1 (Webull Open API).
  - **Charles Schwab Adapter**: Secondary integration (Schwab Developer API / Thinkorswim).
  - Zero hardcoding of broker specifics into core trading logic: switching or adding brokers requires only writing an adapter class without rewriting the bot.
- **Secure Credential Storage**:
  - API keys, secrets, and refresh tokens stored strictly in environment variables / encrypted vaults (`.env.local`).
  - No user passwords or 2FA credentials ever logged or hardcoded.

### 2.5 Safety Controls & Circuit Breakers
- **Duplicate Prevention**: Memory + DB caching of alert IDs and hashes to ensure no alert executes twice.
- **Daily Loss Circuit Breaker**: Auto-pauses bot for the remainder of the trading day once net realized + unrealized loss reaches $1,000.
- **Max Open Positions Limit**: Prevents overleveraging beyond user-defined limit (e.g., max 3–5 simultaneous open trades).
- **Position Reconciliation Loop**: Background task syncing local database state with actual broker positions every 15–30 seconds to catch out-of-band fills, manual interventions, or broker rejections.
- **Emergency Kill Switch**: Manual 1-click pause / close-all accessible via Web Dashboard and Discord command (`/bot pause`, `/bot emergency_exit`).

### 2.6 Web Dashboard (`discordTradingbot/frontend`)
- Real-time bot status indicator (Active, Paused, Circuit Breaker Triggered).
- Live active positions table with current price, PnL ($ and %), stop-loss, and take-profit targets.
- Real-time trade log table with full history of entries, exits, timestamps, and execution prices.
- Daily performance summary widget (Realized PnL, Win Rate, Daily Target progress bar).
- Configuration panel for risk settings ($25k balance, $5k max position, 15% stop loss, 10-20% targets).
- Emergency Kill Switch button with confirmation modal.

### 2.7 Discord Notifications
- Automated Discord embeds sent to a dedicated logging channel:
  - 🟢 **Order Placed / Filled**: Ticker, Strike, Expiry, Contracts, Fill Price, Max Risk.
  - 🟡 **Trim / Reload Executed**: Quantity, Realized PnL, Remaining Contracts.
  - 🔴 **Stop-Loss / Exit Executed**: Reason (Stop Loss / Take Profit / Manual), Net PnL.
  - ⚠️ **Circuit Breaker Alert**: Triggered condition and bot state paused.

---

## 3. Phased Roadmap
- **Phase 1 (Current Contract - 60 Hours)**:
  1. Project scaffolding & environment configuration.
  2. Discord bot listener & OpenAI alert parser.
  3. Risk engine, position sizer & safety circuit breakers.
  4. Paper trading execution engine & Webull Open API adapter.
  5. Real-time web dashboard & Discord notification system.
  6. Historical alert replay testing (with 20–30 real alert samples).
  7. Client onboarding, paper trade verification, documentation & source code delivery.
- **Phase 2 (Future Expansion)**:
  1. Charles Schwab / Thinkorswim live adapter.
  2. Automated multi-account mirror trading.
  3. Advanced trailing stop algorithms and IV crush detection.

