# Options Alert Desk: Frontend UI Specification

Dashboard for the Discord options alert bot (client: Deshann Jackson). It lets the client watch everything the bot does and control it. The visual design lives in the canvas "Options Bot Dashboard" (9 boards: 8 screens plus the shared sidebar). This file turns that design into a build spec for Next.js.

All numbers, alerts and trades shown in the design are **sample data**. Only the risk limits come from the client: $25,000 simulated account, $5,000 max position, 10-20% targets, 15% stop, $1,000 daily loss limit, $1,000 daily profit target.

---

## 1. Goals and rules

- The UI is read-mostly. It never sits in the trading path: the Python backend trades, the dashboard only displays and sends control commands.
- Calm, readable, low-noise. Money and status must be understandable in one glance.
- Every control that can lose money (live mode, emergency stop, close position) needs a confirmation step.
- No secret is ever returned to the browser. Keys are write-only; the UI shows masked placeholders.
- Works from phone width up to wide desktop.

## 2. Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js (App Router) with TypeScript |
| Styling | Tailwind CSS, design tokens as CSS variables |
| Components | shadcn/ui (Button, Input, Dialog, Table, Tabs, Badge, Toast) restyled to the tokens below |
| Charts | Recharts (one area/line chart) |
| Data | Fetch from FastAPI; live updates by server-sent events (SSE) |
| State | React Query for server data, small local state for UI only |
| Auth | Single-user login, httpOnly session cookie, HTTPS only |
| Icons | Lucide (stroke 1.8, 18px) |

## 3. Design tokens

### Colour (dark theme)

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#1F1E1D` | Page background |
| `--sidebar` | `#181716` | Sidebar background |
| `--surface` | `#262523` | Cards |
| `--surface-active` | `#2F2D2A` | Selected nav item, selected option |
| `--border` | `#3B3936` | Card and table borders |
| `--border-strong` | `#4A4743` | Inputs, outline buttons |
| `--text` | `#FAF9F5` | Primary text |
| `--muted` | `#B5B2A7` | Secondary text, labels |
| `--accent` | `#D97757` | Primary buttons, active states, chart line |
| `--gain` | `#86C79A` | Profit, success |
| `--gain-bg` / `--gain-text` | `#243A2C` / `#9AD6AC` | Success chip |
| `--loss` | `#EE8A7B` | Loss |
| `--loss-bg` / `--loss-text` | `#3A2220` / `#F4A99C` | Error and rejected chip, emergency stop |
| `--warn-bg` / `--warn-text` | `#3A3220` / `#E8C98A` | Waiting and not-set-up chip |

Rules: never use colour alone to show gain or loss; always include a sign (+ or -). Text contrast is at least 4.5:1 on its background.

### Typography

| Role | Font | Size / weight |
| --- | --- | --- |
| Page title (h1) | Newsreader, Georgia, serif | 36px / 400 |
| Section title (h2) | Newsreader | 22px / 400 |
| Big numbers (stat cards) | Newsreader | 30-32px / 400 |
| Body, tables, buttons | Inter | 14-15px / 400-500 |
| Labels, notes | Inter | 12-13px / 400 |
| Chips | Inter | 11-12px / 600 |

### Shape and spacing

- Card radius 16px, button and input radius 10px, chip radius 10px, pill radius 22px.
- Card padding 20-22px. Gap between cards 16px; between page sections 24-28px.
- Page padding: 32px top, 40px sides. Content max width 1040px for form pages (API keys, Settings).
- Minimum touch target 44px on every button, input and nav item.

## 4. Layout

```
+----------------+--------------------------------------------+
| Sidebar 248px  | Main content (flex, min-width 0)           |
|                |  Page header (title, subtitle, actions)    |
|  Brand         |  Page sections as cards                    |
|  Nav (9 items) |                                            |
|  Status card   |                                            |
+----------------+--------------------------------------------+
```

- Implement as a wrapping flex row: sidebar `flex: 0 0 248px`, content `flex: 999 1 560px`. Below about 808px width the sidebar stacks above the content (or becomes a top drawer).
- Sidebar background and right border sit on the wrapper so it stretches full height.
- Tables sit in an `overflow-x: auto` box with a minimum width; they scroll sideways on phones.
- Stat grids use 4 columns on desktop, 2 on tablet, 1 on phone.

## 5. Shared components

### Sidebar

- Brand: 34px rounded square (accent background, serif initial), title "Alert Desk", subtitle "Options automation".
- Nav, in order: Cockpit, Alerts, Positions, Orders, History, Risk and limits, Alert sources, **API keys**, Settings.
- Nav item: 44px high, 12px horizontal padding, icon plus label. Active item: `--surface-active` background, white text, 3px accent bar on the left edge. Inactive: muted text.
- Footer status card: green dot and "Bot running", then "Paper account · Webull" and "Last broker sync 12s ago". Data from `/api/status`.

### Page header

- Left: h1 and a one-line muted subtitle.
- Right (Cockpit only): connection pill, **Pause entries** (outline), **Emergency stop** (red-tinted). Other pages put page actions here (for example Export CSV).

### Stat card

Label (muted), big value (serif), 6px progress bar, small note. Used on Cockpit and History.

### Chips

Small rounded labels: success (green), error (red), waiting (amber), neutral (grey). Always text plus colour.

### Buttons

| Type | Style |
| --- | --- |
| Primary | Accent background, dark text, 600 weight |
| Outline | Transparent, `--border-strong` border, white text |
| Danger | `--loss-bg` background, `#8A4A41` border, `--loss-text` text |
| Filter pill | Outline pill; selected = accent background |

### Table

12px muted header row, 14px body, 14px row padding, 1px `--border` line between rows, numeric P&L right aligned and coloured with sign.

### Form field

Label above (13px muted), input 44px high, `--bg` background, `--border-strong` border, helper text below (12px muted). Secret fields use `type=password` with a Show/Hide button.

## 6. Screens

For each screen: purpose, sections, data, states, actions.

### 6.1 Cockpit (`/`)

Purpose: the whole bot at a glance.

1. **Header**: title, connection pill ("Connected · Paper"), Pause entries, Emergency stop.
2. **Stat row (4 cards)**: Account equity (cash available), Net P&L today (percent of $1,000 target), Loss limit left (entries halt at -$1,000), Open positions (n / max).
3. **Equity today**: line chart with a dashed green line at +$1,000 target, solid baseline at the starting equity, dashed red line at -$1,000 halt.
4. **Live alerts**: latest 4 alerts with title, status chip, and one-line note. "View all" links to Alerts.
5. **Open positions**: table (contract, qty, average / mark, stop, open P&L). "Manage" links to Positions.
6. **Footer**: "Broker sync every 15s · Risk check every 2s".

States: loading skeletons; disconnected banner (red) with Reconnect button; empty positions ("No open exposure. Validated trades appear here after the broker confirms execution."); paused banner when entries are paused.

Actions: Pause entries toggles to "Resume entries". Emergency stop opens a confirmation dialog, then cancels working orders and pauses the bot.

### 6.2 Alerts (`/alerts`)

Purpose: see every Discord message, how it was understood, and what happened.

- Filter pills: All, Ordered, Rejected, Ignored.
- One card per alert: time, raw message text, "Understood as" (parsed contract and action), a note (for example the limit price or the rejection reason), and a status chip.
- Statuses: Ordered, Filled, Applied (stop moved), Rejected, Blocked (duplicate or limit), Ignored (commentary).

Data: alert id, received time, raw text, parsed object (ticker, call or put, strike, expiry, entry price, action), outcome, reason.

### 6.3 Positions (`/positions`)

Purpose: manage open contracts.

- One card per position: contract name (serif), opened time, open P&L, facts row (quantity, average / mark, stop with percent, scale-outs done).
- Progress bar from stop to entry to +20% target with a marker for the current mark.
- Actions: **Trim half**, **Move stop to breakeven**, **Close position** (danger). Each asks for confirmation and shows a toast with the result.

### 6.4 Orders (`/orders`)

Purpose: audit trail of everything sent to the broker.

- Table columns: Time, Contract, Side, Type (Limit or Stop), Qty, Price, Status, Reason.
- Statuses: Filled, Working, Rejected, Blocked.
- Reason column explains rejections and blocks (contract not on live chain, duplicate of an earlier alert, over the loss limit).

### 6.5 Trade history (`/history`)

- Summary row: Net P&L this week, Win rate, Average win and loss, Trades closed.
- Closed trades table: Date, Contract, Entry, Exit, Fees, Net P&L.
- Action: **Export CSV**.

### 6.6 Risk and limits (`/risk`)

- Limit cards (3 columns): max position size, stop loss, profit targets, daily loss limit, daily profit target, max open positions.
- Safety checks list, each with an "Active" chip: duplicate order prevention, live option chain validation, maximum price allowance, broker position sync, order status checks, manual pause and emergency stop.
- This page displays limits; editing happens in Settings.

### 6.7 Alert sources (`/sources`)

- Three selectable options with a description underneath each: **Discord bot** (an admin adds the bot to the alert channel), **Follow into own server** (announcement channels only), **Import export file** (replay past alerts for testing, not live).
- Connection cards: Alert channel, Broker API, OpenAI, Notifications, each with a status chip, a note, and a masked identifier.
- Personal-account login tokens are not supported anywhere in the UI, because automating a personal Discord account breaks Discord's rules.

### 6.8 API keys (`/api-keys`)

Purpose: the client or developer enters the connections the bot needs.

| Card | Fields |
| --- | --- |
| OpenAI | API key |
| Discord | Bot token, Server ID, Alert channel ID |
| Webull | App key, App secret, Account ID, Environment (test or live) |

- Secret fields are masked, with Show/Hide. Each card has **Save**, **Test connection**, a status chip (Not set up, Saved, Connected, Error) and a note.
- After saving, a field shows a masked placeholder only; entering a new value replaces the stored one. The browser never receives the stored secret.
- A closing line warns not to share keys in chat or screenshots and suggests a spend-capped OpenAI project key and a bot token limited to reading one channel.

### 6.9 Settings (`/settings`)

- **Trading mode**: Paper or Live toggle with a note. Switching to Live opens a confirmation dialog that repeats the limits and requires typing "LIVE".
- **Limits form**: max position size, stop loss %, daily loss limit, daily profit target, max open positions, max price above alert %. Save and Reset buttons.
- **Change history**: list of what changed and when.

## 7. Interaction details

- **Live updates**: one SSE connection (`/api/stream`) pushes events: `alert`, `order`, `position`, `pnl`, `status`. The UI updates cards in place; no full reload.
- **Connection state**: if the stream drops, show the red banner with Reconnect and retry automatically with backoff.
- **Confirmations**: Emergency stop, Close position, Live mode and Reset use a Dialog with a clear title, the consequence in one sentence, a cancel button first, and the confirm button last.
- **Toasts**: bottom right, 4 seconds, success or error, with the order or setting name.
- **Loading**: skeleton blocks in the shape of the card; never a blank page.
- **Empty states**: one short sentence saying what will appear and when.

## 8. Accessibility

- Real `<button>`, `<a>`, `<input>` with `<label>`; icon-only buttons have `aria-label`.
- Visible focus ring (2px accent outline, 2px offset) on every interactive element.
- Chart has a text alternative (current equity, target, halt line).
- Do not rely on colour alone for gain, loss or status.
- Full keyboard navigation; dialogs trap focus and close on Escape.

## 9. Backend endpoints the UI uses

| Method and path | Purpose |
| --- | --- |
| `GET /api/status` | Bot state, mode, broker connection, last sync |
| `POST /api/pause`, `POST /api/resume` | Pause or resume new entries |
| `POST /api/emergency-stop` | Cancel working orders and halt |
| `GET /api/summary` | Equity, P&L today, loss limit left, open count |
| `GET /api/equity?range=today` | Points for the equity chart |
| `GET /api/alerts?status=` | Alert list |
| `GET /api/positions`, `POST /api/positions/{id}/trim`, `/breakeven`, `/close` | Positions and actions |
| `GET /api/orders` | Order list |
| `GET /api/trades`, `GET /api/trades.csv` | History and export |
| `GET /api/limits`, `PUT /api/limits` | Read and change limits |
| `PUT /api/mode` | Switch paper or live |
| `PUT /api/keys/{openai,discord,webull}` | Write-only key save |
| `POST /api/keys/{name}/test` | Test a connection |
| `GET /api/stream` | SSE events |

## 10. Suggested project structure

```
frontend/
  app/
    layout.tsx               # fonts, theme, sidebar shell
    page.tsx                 # Cockpit
    alerts/page.tsx
    positions/page.tsx
    orders/page.tsx
    history/page.tsx
    risk/page.tsx
    sources/page.tsx
    api-keys/page.tsx
    settings/page.tsx
    login/page.tsx
  components/
    sidebar.tsx
    page-header.tsx
    stat-card.tsx
    status-chip.tsx
    equity-chart.tsx
    alert-card.tsx
    position-card.tsx
    data-table.tsx
    confirm-dialog.tsx
    key-field.tsx
  lib/
    api.ts                   # typed fetch helpers
    stream.ts                # SSE hook
    format.ts                # money, percent, time
  styles/tokens.css          # the CSS variables from section 3
```

## 11. Build order (suggested hours, estimate)

| Step | Work | Hours |
| --- | --- | --- |
| 1 | Shell: tokens, fonts, sidebar, login, layout | 4 |
| 2 | Cockpit with stat cards, chart, live alerts, positions, SSE | 6 |
| 3 | Alerts, Orders, History tables and filters | 4 |
| 4 | Positions actions and confirm dialogs | 3 |
| 5 | Risk, Settings, mode switch | 3 |
| 6 | API keys and Sources | 3 |
| 7 | Responsive pass, accessibility, polish | 3 |

Roughly 26 hours. This sits outside the 60 hours the client approved for the backend, so get written approval before logging these hours.

## 12. Open questions for the client

1. Does he want the dashboard at all, and will he approve the extra hours?
2. Single user, or will a second person (his partner) need a login?
3. Light theme needed, or dark only?
4. Which notification channel: Discord webhook or Telegram?
5. Should the bot hold positions overnight, or close everything at end of day?
6. What happens when the $1,000 daily profit target is hit: stop trading or just notify?
7. Maximum open positions (the design uses 4 as a placeholder).

## 13. Reference

- Design canvas: https://claude.ai/artifact/WkPwS6rqzGkDhnVAxiPPwZ (private; share from its Share menu).
- Related planning doc: "Discord Options Alert Bot: Requirements and Plan".
