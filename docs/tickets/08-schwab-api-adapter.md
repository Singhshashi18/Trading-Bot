# 08: Charles Schwab / Thinkorswim API Adapter Scaffold

**What to build:**
Modular adapter implementing `BrokerBase` for the Charles Schwab Individual Trader API, providing future-proof brokerage flexibility as requested by Deshann. Allows switching from Webull to Schwab via a single environment variable change (`ACTIVE_BROKER=schwab`) without rewriting the trading bot.

**Blocked by:** 03-broker-adapter-interface-and-paper-broker, 06-order-execution-state-machine

**Status:** complete

## Technical Specifications

### 1. Schwab Trader API Architecture (`brokers/schwab.py`)
- Official documentation: Schwab Developer Portal (Individual Trader API).
- Authentication:
  - OAuth2 authorization code grant flow with PKCE.
  - Access token refresh automation.
  - *Note for Client*: Schwab refresh tokens expire every 7 days and require a browser login; the adapter structure gracefully accommodates this via token storage.
- Account Hash identifier for targeting specific trading accounts.

### 2. Core Capabilities
- Maps Schwab's option symbology to our internal `OptionContract` schema.
- Fetches option chains and current streaming quotes.
- Prepares order submission payload for options single-leg orders.

## Acceptance Criteria
- [x] `SchwabBroker` implements all abstract methods of `BrokerBase`.
- [x] Translates internal order representations into Schwab API payload format.
- [x] Swapping `ACTIVE_BROKER=schwab` in `.env` initializes the Schwab adapter cleanly.
- [x] Mocked unit tests verify schema mapping and request building.
