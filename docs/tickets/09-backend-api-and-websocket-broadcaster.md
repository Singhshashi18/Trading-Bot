# 09: FastAPI Backend REST Endpoints & WebSocket Event Bus

**What to build:**
A high-performance FastAPI server exposing secure REST control endpoints and a low-latency WebSocket event broadcaster. Streams live trade updates, order fills, PnL changes, and system health status to the frontend web dashboard.

**Blocked by:** 01-project-scaffolding-and-contracts, 06-order-execution-state-machine

**Status:** complete

## Technical Specifications

### 1. REST Endpoints (`api/routes.py`)
- `GET /api/status`: System state (RUNNING, PAUSED, CIRCUIT_BREAKER), active broker, daily PnL, open position count.
- `GET /api/positions`: Array of active positions with current price, stop loss, take profit targets, and unrealized PnL.
- `GET /api/trades`: Paginated historical trade logs with realized PnL and timestamps.
- `GET /api/alerts`: History of recent raw and parsed Discord alert messages.
- `POST /api/control/pause`: Toggles manual bot pause/resume.
- `POST /api/control/kill-switch`: Emergency action: cancels all open orders and liquidates active positions immediately.
- `PUT /api/config`: Dynamically updates risk settings (position size cap, stop loss %, profit target %).

### 2. WebSocket Event Bus (`api/websocket.py`)
- Real-time channel `/ws` broadcasting:
  - `ALERT_RECEIVED`: Raw text and timestamp.
  - `SIGNAL_PARSED`: Extracted parameters and confidence score.
  - `ORDER_FILLED`: Execution price, quantity, and assigned stop loss.
  - `POSITION_UPDATED`: Mark-to-market price and PnL tick.
  - `CIRCUIT_BREAKER_TRIGGERED`: Halt warning and daily loss total.

## Acceptance Criteria
- [x] FastAPI app launches with CORS configuration and OpenAPI `/docs`.
- [x] Endpoints validate inputs with Pydantic and return strict JSON models.
- [x] WebSocket client can connect and receive live event broadcasts.
- [x] Control endpoints (Pause, Emergency Kill Switch) execute immediately with safety checks.
- [x] Pytest API client tests in `tests/test_api.py` verify all endpoints.
