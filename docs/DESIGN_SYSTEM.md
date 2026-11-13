# Frontend Design System & UI/UX Specifications

**Project**: Discord Options Alert Bot - Web Dashboard  
**Path**: `discordTradingbot/frontend/`  
**Stack**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui primitives, Lucide / Phosphor Icons, Recharts  
**Design Skills Applied**: `design-taste-frontend`, `ui-styling`, `ui-ux-pro-max`, `colorize`, `impeccable`

---

## 1. Design Read & Principles

> **Design Read**: *"High-precision dark financial cockpit for algorithmic options trading, with a Bloomberg/Linear-style dark aesthetic, leaning toward shadcn/ui + Tailwind + Geist/Geist Mono typography + strict tactile state transitions."*

- **The Dials**:
  - `DESIGN_VARIANCE: 5` (clean, disciplined, structured financial bento grid)
  - `MOTION_INTENSITY: 4` (tactile micro-interactions, fast 150ms spring physics, zero decorative lag)
  - `VISUAL_DENSITY: 8` (high-density cockpit, tabular figures, instant glanceability)

---

## 2. Color Palette & Token System

```
Background Base:       #080C14  (Ultra-deep midnight obsidian)
Card / Surface:        #0F172A  (Slate 900)
Card Border:           #1E293B  (Slate 800 hairline, 1px)
Header / Sub-surface:  #131F37  (Slightly elevated container)
Text Primary:          #F8FAFC  (Slate 50, crisp high-contrast)
Text Muted / Labels:   #94A3B8  (Slate 400)
Text Faint / Borders:  #475569  (Slate 600)

Semantic Color Tokens:
- Brand Accent:        #06B6D4  (Cyan 500 - Live Gateway & Active Signal indicator)
- Gain / Profit / Call:#10B981  (Emerald 500 - Bullish / Realized Gains)
- Loss / Stop / Put:   #F43F5E  (Rose 500 - Bearish / Stop Loss / Drawdown)
- Warning / Trim:      #F59E0B  (Amber 500 - Partial Trim / Pending Approval)
- Emergency Halt:      #EF4444  (Red 500 - Circuit Breaker Tripped / Panic Kill Switch)
```

---

## 3. Typography & Tabular Figures

- **Headings & Labels**: `Geist Sans` (`font-sans font-medium tracking-tight`)
- **Financial Numbers & Code**: `Geist Mono` or `JetBrains Mono` (`font-mono`)
- **Anti-Jitter Rule**: All prices, quantities, PnL percentages, and timestamps MUST use CSS `tabular-nums` (`font-mono tabular-nums`) so numbers update smoothly without shifting cell widths.

---

## 4. Component Hierarchy & Blueprint

### 4.1 Top Navigation & Bot Status Bar (`BotStatusBar.tsx`)
- **Brand / Ticker Logo**: "OptionsBot · Phase 1"
- **Broker Mode Badge**:
  - `[ 🟢 PAPER TRADING - SIMULATED ]` or `[ 🔵 LIVE BROKER - WEBULL ]`
- **Gateway Health**:
  - Pulsing status dot + "Discord Gateway: Connected (<15ms)"
- **Emergency Kill Switch Button**:
  - High-visibility red outlined button with exclamation triangle: `[ 🛑 EMERGENCY STOP ]`
  - Clicking triggers `EmergencyKillSwitchModal.tsx` requiring deliberate confirmation to cancel open orders and close positions.

### 4.2 Top Metric Cards (`MetricCards.tsx`)
1. **Account Balance & Buying Power**:
   - Starting: `$25,000.00` | Current Mark: `$25,480.00` (`+$480.00 (+1.9%)`)
2. **Today's PnL & Dual-Limit Gauge**:
   - Current: `+$350.00`
   - Progress bar toward **+$1,000 Daily Target** (Green progress)
   - Safety buffer before **-$1,000 Daily Loss Circuit Breaker** (Red threshold marker)
3. **Active Positions Meter**:
   - Display: `2 / 4 Max Open` (Caps overleveraging)
4. **Execution Win Rate & Stats**:
   - `4 Trades Today` | `75% Win Rate` | Avg Hold Time: `24 mins`

### 4.3 Active Positions Cockpit (`ActivePositionsTable.tsx`)
- Table with columns:
  - **Ticker & Option**: `SPY 505 CALL` (Badged in Emerald) / `TSLA 215 PUT` (Badged in Rose)
  - **Expiration**: `Nov 06 (0DTE / Weekly)`
  - **Quantity**: `10 Contracts`
  - **Entry Fill Price**: `$2.45`
  - **Mark Price**: `$2.75`
  - **Unrealized PnL**: `+$300.00 (+12.2%)`
  - **Stop-Loss Level**: `$2.08 (-15%)` or `$2.45 (BREAKEVEN)`
  - **Target 1 / Target 2**: `$2.70 (+10% - HIT)` / `$2.94 (+20%)`
  - **Quick Action Buttons**:
    - `[ Trim 50% ]` (Amber button)
    - `[ Breakeven Stop ]` (Cyan button)
    - `[ Close Now ]` (Rose outline button)

### 4.4 Live Discord Alert Stream (`LiveAlertStream.tsx`)
- High-density terminal feed styled with hairline dividers.
- Displays incoming raw alert text:
  - e.g.: `"[10:14:22] LeadTrader: BTO SPY 505C 11/06 @ 2.45"`
- Shows pipeline extraction pill:
  - `[ PARSED: SPY | CALL | 505 | 11/06 | LIMIT $2.45 ]`
- Shows risk validation badge:
  - `[ RISK APPROVED: $2,450 / $5,000 cap | Pos 1/4 ]`
- Shows execution outcome:
  - `[ FILLED: PaperBroker #PB-88219 @ $2.45 ]`

### 4.5 Execution History & Audit Log (`TradeHistoryTable.tsx`)
- Searchable, filterable table recording:
  - Closed Date/Time
  - Symbol & Contract
  - Entry Price & Exit Price
  - Total Contracts Traded
  - Realized Profit/Loss ($ and %)
  - Reason (e.g. `Target 2 Filled`, `Stop-Loss Triggered`, `Manual Exit`)

### 4.6 Settings & Risk Controls (`SettingsModal.tsx`)
- Accessible via gear icon in top bar.
- Form controls for Deshann's parameters:
  - Account Size ($25,000 default)
  - Max Position Size ($5,000 default)
  - Stop Loss Percentage (15% default)
  - Take Profit Staged Targets (10% and 20%)
  - Daily Loss Circuit Breaker ($1,000 default)
  - Daily Profit Milestone ($1,000 default)
  - Max Open Concurrent Positions (4 default)

---

## 5. Interaction States & Tactile Feedback

- **Button Press**: Active state applies `-translate-y-[1px]` and `scale-[0.98]` with active ring highlight.
- **WebSocket Reconnection**: If WebSocket disconnects, status badge flashes amber with automatic exponential reconnects (1s, 2s, 5s) and reconnect banner.
- **Circuit Breaker Triggered State**: If -$1,000 loss occurs, entire top bar turns flashing rose red with a prominent banner: `[ ⚠️ CIRCUIT BREAKER ACTIVATED: -$1,000 DAILY LOSS REACHED. ALL NEW ENTRIES HALTED. ]`

