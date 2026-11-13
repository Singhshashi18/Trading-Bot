# Security, Compliance & Trading Safety Specification

This document details all security policies, capital preservation controls, and fail-safe protocols implemented across the Custom Options Alert Automation System.

---

## 1. Capital Protection & Safety Circuit Breakers

| Safety Mechanism | Specification | Implementation Detail |
| :--- | :--- | :--- |
| **Daily Loss Circuit Breaker** | -$1,000 Hard Limit | Real-time tracking: `realized_pnl + unrealized_pnl`. Once <= -$1,000, bot automatically transitions to `PAUSED_CIRCUIT_BREAKER`, rejects all new orders, and posts emergency alert. |
| **Max Position Sizing** | $5,000 Hard Cap | Sizing engine enforces: `position_cost = min(balance * 0.20, 5000.0)`. Contract count is strictly floored to never exceed $5,000. |
| **Max Open Positions** | 4 Concurrent Max | Prevents overleveraging across multiple open trades. |
| **Automated Stop-Loss** | 15% Below Fill | Computed and attached immediately upon order execution (`fill_price * 0.85`). |
| **Slippage Protection** | Limit Orders Only | Market orders are **banned** for options entries. All buy orders are submitted as limit orders with a strict price allowance cap (`MAX_SLIPPAGE_ALLOWANCE = $0.10`). |
| **Duplicate Prevention** | SHA-256 Fingerprinting | Message ID caching + content hash (`sha256(ticker + strike + expiry + action)`) with 300s cooldown prevents duplicate orders. |
| **Position Reconciliation** | 15–30s Polling | Automated background task syncs local DB records against the broker's live API to catch out-of-band fills, manual interventions, or broker errors. |
| **Emergency Kill Switch** | 1-Click Panic Stop | Accessible via Web Dashboard and Discord command (`/bot emergency_stop`). Instantly cancels open orders and liquidates open positions. |

---

## 2. API & Credential Security Protocol

1. **Trade-Only / Read-Only Scopes**:
   - Broker API keys (Webull / Schwab) must **never** be granted "Funds Transfer", "Withdrawal", or "Account Management" permissions. Only "Market Data" and "Trading / Orders" permissions are used.
2. **Secrets Isolation & Zero-Leak Guarantee**:
   - `.gitignore` strictly blocks all `.env`, `.pem`, `.key`, and database files from being committed to Git.
   - All runtime secrets are loaded strictly via `pydantic-settings` from local environment variables.
   - All sensitive values (API keys, bot tokens, webhook URLs) are masked in logs (e.g. `sk-proj-...8a9f`).
3. **Local Architecture**:
   - The application runs entirely on the client's local computer or private VPS. No proprietary trading data or credentials pass through any external third-party servers.

---

## 3. Discord Platform & ToS Compliance

1. **Standard Gateway Bot Only**:
   - The bot connects strictly using an official Discord Bot Token registered under the Discord Developer Portal.
   - **No Self-Botting**: Personal user tokens are strictly prohibited to comply with Discord Terms of Service and eliminate the risk of account suspension.
2. **Rate Limit Handling**:
   - Implements exponential backoff and respects HTTP 429 `Retry-After` headers on both the Discord Gateway and outbound webhooks.

---

## 4. Web Dashboard & API Security

1. **CORS Restrictions**:
   - The FastAPI backend accepts requests only from explicitly whitelisted origins (`http://localhost:3000`).
2. **Control Endpoints Authorization**:
   - Endpoints executing trades, adjusting settings, or triggering the Kill Switch require a secret Bearer token (`SECRET_KEY`).
3. **Double Confirmation on Critical Actions**:
   - The frontend Emergency Kill Switch requires deliberate two-step confirmation before dispatching liquidation calls.

