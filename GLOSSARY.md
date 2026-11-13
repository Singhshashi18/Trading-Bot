# Domain Glossary: Custom Options Alert Automation System

This document establishes the ubiquitous language and domain concepts for the project.

## 1. Options & Market Terminology
- **Underlying (Ticker)**: The primary stock or index asset (e.g., `SPY`, `TSLA`, `NVDA`, `QQQ`).
- **Option Contract**: A standardized financial contract representing 100 shares of the underlying asset.
- **Contract Type**: Either a `CALL` (bullish expectation) or `PUT` (bearish expectation).
- **Strike Price**: The fixed price at which the option holder can buy or sell the underlying asset.
- **Expiration Date (Expiry)**: The date upon which the option contract matures and becomes void. May be 0DTE (same-day expiration) or multi-day/monthly.
- **Premium / Fill Price**: The market price paid per share for the option (multiplied by 100 for total contract cost).
- **Option Chain**: The complete live matrix of available strike prices, expiration dates, and bid/ask quotes for an underlying security.
- **Slippage Allowance**: The maximum buffer above the alert's stated price the bot is permitted to pay when submitting limit orders.

## 2. Discord Alert Vocabulary
- **Entry Alert**: The initial notification indicating a new position to open (e.g., "BTO SPY 505C 11/06 @ 2.45").
- **BTO / Buy to Open**: The action of entering a long options position.
- **Trim**: Partial exit of an open position to lock in profit (e.g., "Trim 50% here at +20%").
- **Reload**: Adding contracts to an existing active position.
- **Breakeven Stop (BE)**: Adjusting the stop-loss order to the original purchase price so the remaining contracts are risk-free.
- **Trailing Stop**: Incrementally advancing the stop-loss price upwards as the contract price climbs.
- **STC / Sell to Close / All Out**: Completely exiting all remaining contracts of an open position.

## 3. Risk Management & System Architecture
- **Simulated Account ($25,000)**: Starting account balance used during paper-trading and position-sizing calculations.
- **Max Position Size ($5,000)**: The strict dollar ceiling that can be allocated to any single options trade.
- **Daily Loss Limit ($1,000)**: Hard circuit breaker that suspends all new trades for the day if total daily losses equal or exceed $1,000.
- **Daily Profit Target ($1,000)**: Stated daily milestone for the trader.
- **Stop-Loss (15%)**: Default risk threshold where an active trade is automatically liquidated if the premium declines 15% from entry.
- **Profit Target (10% - 20%)**: Staged levels where partial trims are triggered.
- **Broker Adapter**: A modular abstraction layer (`BrokerBase`) allowing interchangeable execution engines (Paper Trading, Webull, Charles Schwab) without modifying core trading logic.
- **Position Reconciliation**: An automated periodic sync (every 15–30s) comparing local database records against the broker's live API to eliminate discrepancies.
- **Emergency Kill Switch**: A software panic button that instantly cancels open orders, prevents new entries, and optionally liquidates open positions.
