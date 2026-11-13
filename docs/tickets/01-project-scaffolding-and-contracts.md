# 01: Project Scaffolding & Core Data Contracts

**What to build:**
Establish the core foundational architecture of both `discordTradingbot/backend` and `discordTradingbot/frontend`.
1. **Backend**: Pydantic v2 domain schemas, SQLAlchemy ORM models, SQLite database initialization with auto-migrations, and environment configuration management with validation.
2. **Frontend**: Next.js 15 / React 19 / TypeScript / Tailwind CSS setup with design tokens configured matching `docs/DESIGN_SYSTEM.md`.

**Blocked by:** None (can start immediately)

**Status:** complete

## Technical Specifications

### 1. Project Directory Layout
```
discordTradingbot/
├── backend/
│   ├── src/
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   ├── schemas.py      # Pydantic v2 contracts
│   │   │   └── db_models.py    # SQLAlchemy tables
│   │   ├── config.py           # Pydantic Settings
│   │   ├── database.py         # Async SQLite engine & session factory
│   │   └── main.py             # FastAPI entrypoint
│   ├── tests/
│   │   ├── conftest.py         # Pytest fixtures & in-memory test DB
│   │   └── test_scaffold.py
│   ├── requirements.txt
│   ├── .env.example
│   └── README.md
└── frontend/
    ├── src/
    │   ├── app/
    │   │   ├── layout.tsx
    │   │   └── page.tsx
    │   ├── components/
    │   ├── lib/
    │   │   └── utils.ts
    │   └── types/
    │       └── trading.ts
    ├── package.json
    ├── tailwind.config.ts
    └── tsconfig.json
```

### 2. Core Pydantic Contracts (`schemas.py`)
- `SignalAction`: Enum (`BTO`, `TRIM`, `RELOAD`, `MOVE_STOP_BREAKEVEN`, `TRAILING_STOP`, `ALL_OUT`, `IGNORE`).
- `ContractType`: Enum (`CALL`, `PUT`).
- `TradeSignal`:
  - `action`: `SignalAction`
  - `ticker`: `str` (uppercase, e.g. "SPY", "TSLA")
  - `contract_type`: `Optional[ContractType]`
  - `strike_price`: `Optional[float]`
  - `expiration_date`: `Optional[date]`
  - `entry_price`: `Optional[float]`
  - `trim_pct`: `Optional[float]` (e.g. 50.0 for 50%)
  - `confidence`: `float` (0.0 to 1.0)
  - `raw_message`: `str`
  - `discord_message_id`: `str`
  - `timestamp`: `datetime`
- `OrderRequest`: `ticker`, `contract_type`, `strike`, `expiry`, `quantity`, `order_type` (LIMIT), `limit_price`, `stop_loss_price`.
- `Position`: `position_id`, `ticker`, `strike`, `expiry`, `contract_type`, `quantity`, `entry_price`, `current_price`, `unrealized_pnl`, `stop_loss_price`, `stage` (OPEN, TRIMMED_1, BE_STOP).

### 3. Database Schema (`db_models.py`)
- `trades`: Historical log of all entries, trims, and exits with realized PnL.
- `positions`: Active open positions tracked in real-time.
- `processed_messages`: Tracks `message_id`, `hash`, and `timestamp` for deduplication.
- `audit_logs`: Every system event, risk rejection, and broker response with JSON payload.

### 4. Frontend Foundation (`frontend/`)
- Tailwind configuration embedding tokens from `docs/DESIGN_SYSTEM.md`:
  - Background `#080C14`, Surface `#0F172A`, Border `#1E293B`.
  - Brand Cyan `#06B6D4`, Emerald `#10B981`, Rose `#F43F5E`, Amber `#F59E0B`.
- TypeScript domain types mirroring Pydantic schemas (`types/trading.ts`).

## Acceptance Criteria
- [x] `requirements.txt` includes: `fastapi`, `uvicorn`, `discord.py`, `openai`, `pydantic-settings`, `sqlalchemy`, `aiosqlite`, `pytest`, `pytest-asyncio`.
- [x] Pydantic schemas validate correctly with strict typing and serialization tests.
- [x] SQLite database initializes automatically with all required tables on startup.
- [x] Configuration loader validates `.env` values and supplies Deshann's initial defaults ($25k balance, $5k max trade, 15% stop loss, $1k loss limit).
- [x] Frontend scaffold initializes cleanly with design tokens matching `docs/DESIGN_SYSTEM.md`.
- [x] `pytest tests/test_scaffold.py` passes with 100% green status.
