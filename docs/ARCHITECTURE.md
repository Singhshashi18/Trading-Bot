# Architecture & Technical Design: Discord Options Trading Automation

## 1. System Overview

The system is split into two primary applications:
1. **`discordTradingbot/backend/`**: Python / FastAPI async service running the Discord gateway listener, OpenAI signal parser, order state machine, pluggable broker adapters, and reconciliation engine.
2. **`discordTradingbot/frontend/`**: Modern React / TypeScript dashboard powered by Tailwind CSS, providing real-time WebSocket monitoring, risk controls, manual override/kill switch, and trade audit logs.

```mermaid
flowchart TD
    subgraph Discord["Discord Ecosystem"]
        A[Discord Channel Alerts] -->|Gateway WebSocket| B[Discord Listener Bot]
    end

    subgraph Backend["discordTradingbot / backend"]
        B -->|Raw Text Alert| C[Deduplication & Regex Filter]
        C -->|Unseen Potential Trade| D[OpenAI JSON Parser<br/>gpt-4o-mini structured output]
        D -->|Parsed Signal| E[Risk Management & Validation Engine]
        
        E -->|Checks: Daily Loss, Max Positions, Sizing| F{Risk Passed?}
        F -->|No| G[Log Rejection & Alert Discord Log Channel]
        F -->|Yes| H[Order Execution State Machine]
        
        H -->|Execute Order| I[Broker Adapter Interface]
        
        subgraph Adapters["Broker Adapters"]
            I -->|Paper Mode| J1[Paper Trading Simulator Engine]
            I -->|Webull API| J2[Webull Open API Adapter]
            I -->|Schwab API| J3[Schwab / Thinkorswim Adapter]
        end
        
        J1 -->|Fills / Updates| K[Database SQLite / Audit Log]
        J2 -->|Fills / Updates| K
        J3 -->|Fills / Updates| K
        
        L[Reconciliation Loop<br/>Every 15-30s] -->|Query Broker State| I
        L -->|Sync Drift / Auto-resolve| K
        
        K -->|WebSocket Broadcast| M[FastAPI WebSocket / REST Server]
    end

    subgraph Frontend["discordTradingbot / frontend"]
        M -->|Real-time Fills & PnL| N[React / TS Web Dashboard]
        N -->|Emergency Kill Switch / Config| M
    end
```

---

## 2. Backend Component Architecture

### 2.1 Discord Listener (`backend/src/listeners/discord_bot.py`)
- Uses `discord.py` / `nextcord` websocket gateway client.
- Listens to configured channel IDs (`DISCORD_ALERT_CHANNEL_IDS`).
- Computes SHA256 content hashes + message ID tracking to reject duplicates.
- Dispatches raw messages asynchronously to the processing queue.

### 2.2 Alert Parser (`backend/src/parsers/ai_parser.py`)
- Employs OpenAI's Structured Outputs (`response_format={"type": "json_schema", ...}`).
- Canonical output schema:
  ```json
  {
    "action": "BUY_TO_OPEN" | "TRIM" | "RELOAD" | "MOVE_STOP_BREAKEVEN" | "TRAILING_STOP" | "CLOSE_ALL" | "IGNORE",
    "ticker": "SPY",
    "contract_type": "CALL" | "PUT",
    "strike_price": 505.0,
    "expiration_date": "2026-11-06",
    "entry_price": 2.45,
    "trim_percentage": 50,
    "new_stop_price": 2.45,
    "confidence_score": 0.95,
    "raw_reasoning": "Lead trader entered SPY 505C Nov 6 at 2.45 with 15% stop"
  }
  ```
- Fast Regex pre-check filters out casual channel chat before spending API tokens.

### 2.3 Risk Engine & Circuit Breakers (`backend/src/risk/risk_manager.py`)
- Evaluates:
  1. **Daily Loss Check**: Calculates `realized_pnl_today + unrealized_pnl_today`. If `<= -$1,000`, bot transitions to `PAUSED` and rejects new orders.
  2. **Max Position Sizing**: Formula: `position_dollars = min(account_balance * 0.20, MAX_POSITION_SIZE, 5000)`. Computes allowed contract quantity: `quantity = floor(position_dollars / (option_premium * 100))`.
  3. **Max Open Positions**: Caps total open concurrent trades (default 4).
  4. **Duplicate Signal Guard**: Ensures no identical contract is purchased while an active position is open unless an explicit `RELOAD` signal is detected.

### 2.4 Broker Adapter Interface (`backend/src/brokers/base.py`)
```python
from abc import ABC, abstractmethod
from typing import List, Optional
from backend.src.models import OrderRequest, OrderResult, Position, OptionContract

class BrokerBase(ABC):
    @abstractmethod
    async def get_balance(self) -> float:
        """Returns total liquidated account balance."""
        pass

    @abstractmethod
    async def get_positions(self) -> List[Position]:
        """Returns currently open positions from broker."""
        pass

    @abstractmethod
    async def validate_option_contract(self, ticker: str, contract_type: str, strike: float, expiry: str) -> Optional[OptionContract]:
        """Validates contract on real option chain and returns bid/ask/mid price."""
        pass

    @abstractmethod
    async def place_order(self, order: OrderRequest) -> OrderResult:
        """Submits limit/market order to broker."""
        pass

    @abstractmethod
    async def cancel_order(self, order_id: str) -> bool:
        """Cancels open order."""
        pass
```

- **`PaperBroker`**: Fully featured local simulation calculating virtual fills, slippage, bid/ask spreads, and unrealized PnL based on simulated or live quotes.
- **`WebullBroker`**: Connects via Webull Open API with signature verification.
- **`SchwabBroker`**: Connects via Charles Schwab Individual Trader API with OAuth2 token renewal.

### 2.5 Order Execution State Machine (`backend/src/execution/order_manager.py`)
- Tracks lifecycle transitions:
  `PENDING_VALIDATION` -> `SUBMITTED` -> `FILLED` -> `PARTIALLY_TRIMMED` -> `STOP_ADJUSTED` -> `CLOSED`
- Automatically schedules take-profit and stop-loss monitors upon order fill.
- Dispatches Discord notification embeds upon every status transition.

---

## 3. Frontend Component Architecture (`discordTradingbot/frontend/`)

- **Tech Stack**: React 19 / Next.js / Vite, Tailwind CSS, Lucide Icons, Recharts.
- **Design System**: High-contrast dark financial UI (`#0B0F19` slate dark, emerald green for profit, rose red for risk, cyan for active signals) aligned with `ui-ux-pro-max` guidelines.
- **Key Modules**:
  1. `BotStatusBar`: Top banner indicating Live/Paper mode, gateway health, and Emergency Kill Switch.
  2. `MetricCards`: Account Balance, Daily PnL vs $1,000 Target, Open Positions count, Win Rate.
  3. `ActivePositionsTable`: Real-time updates with quick-action buttons (Trim 50%, Breakeven Stop, Close Now).
  4. `LiveAlertStream`: Incoming Discord alerts, parsed fields, and execution status.
  5. `AuditLogTable`: Complete chronological record of signals, API requests, and broker responses.
  6. `SettingsModal`: Adjust parameters ($25k balance, $5k max position, 15% stop loss, profit target thresholds).

