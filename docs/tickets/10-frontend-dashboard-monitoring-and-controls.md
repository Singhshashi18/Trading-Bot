# 10: Frontend Web Dashboard & Emergency Control Panel

**What to build:**
A financial-grade, real-time web dashboard built in `discordTradingbot/frontend` using Next.js / React 19, TypeScript, Tailwind CSS, Lucide icons, and Recharts. Implements high-contrast dark financial UI principles (`#0B0F19` obsidian slate, emerald `#10B981` gains, rose `#F43F5E` risk, cyan `#06B6D4` alerts) with zero visual clutter. Features live WebSocket updates, an active positions table, a daily performance widget, a live alert stream, an emergency kill switch modal, and a settings configuration panel.

**Blocked by:** 09-backend-api-and-websocket-broadcaster

**Status:** complete

## UI/UX Design Specifications (`ui-ux-pro-max` & `frontend-ui-ux-engineer`)

### 1. Visual Hierarchy & Theme Tokens
- **Background**: `#0B0F19` deep slate dark.
- **Card Surfaces**: `#131B2E` with subtle border `#1E293B`.
- **Accent Tokens**:
  - Green/Bull/Profit: `#10B981` (emerald-500)
  - Red/Bear/Risk: `#F43F5E` (rose-500)
  - Active Signals/Info: `#06B6D4` (cyan-500)
  - Warning/Caution: `#F59E0B` (amber-500)

### 2. Core Dashboard Components & Views
1. **`BotStatusBar.tsx`**:
   - Connection indicator (Pulsing green dot: Live Gateway WebSocket connected).
   - Mode badge: `[ PAPER TRADING ]` or `[ LIVE - WEBULL ]`.
   - Bot State: `RUNNING` (green), `PAUSED` (amber), `CIRCUIT BREAKER` (red flashing).
   - Primary Action Button: **Emergency Kill Switch** (red bordered button with confirmation modal).
2. **`MetricCards.tsx`**:
   - **Simulated / Account Balance**: $25,000.00 (+ unrealized PnL).
   - **Today's PnL**: Real-time ticker with progress bar toward the **$1,000 Daily Target** and safety buffer before the **-$1,000 Daily Loss Limit**.
   - **Active Positions**: `2 / 4 max`.
   - **Win Rate & Total Trades Today**: e.g., 4 trades, 75% win rate.
3. **`ActivePositionsTable.tsx`**:
   - Columns: Ticker, Type (CALL/PUT badge), Strike, Expiry, Qty, Entry Price, Mark Price, PnL ($ and %), Stop Loss, Target 1, Target 2.
   - Quick Action Buttons per row:
     - `Trim 50%` (amber pill button)
     - `Breakeven Stop` (blue pill button)
     - `Close Position` (rose pill button)
4. **`LiveAlertStream.tsx`**:
   - Real-time terminal-style stream of Discord messages.
   - Shows raw message text -> extracted parameters badge -> execution status (Placed / Filled / Rejected).
5. **`TradeHistoryTable.tsx`**:
   - Filterable chronological table of past closed trades with net profit/loss, entry/exit timestamps, and duration.
6. **`SettingsModal.tsx`**:
   - Sliders and input fields for:
     - Account Balance ($25,000 default)
     - Max Position Size ($5,000 default)
     - Stop Loss % (15% default)
     - Profit Targets (10% and 20% default)
     - Max Open Positions (4 default)
7. **`EmergencyKillSwitchModal.tsx`**:
   - High-impact confirmation dialog: "Are you sure you want to cancel all pending orders and immediately liquidate all open positions?"

## Acceptance Criteria
- [x] Responsive, ultra-clean financial dark-mode interface with zero layout shift.
- [x] Connects to backend WebSocket and updates prices, positions, and logs in real-time without refreshing.
- [x] Manual actions (Trim 50%, Breakeven Stop, Close) send API requests and provide instant toast feedback.
- [x] Emergency Kill Switch requires deliberate confirmation and triggers backend liquidation.
- [x] Metric cards visualize distance to both the +$1,000 profit milestone and -$1,000 loss circuit breaker.
- [x] Unit & component tests verify rendering, state updates, and error handling.
