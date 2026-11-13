# Discord Options Alert Bot: Requirements and Plan

Nov 3, 2026 · @unknown

## Project overview

Phase 1 is a personal-use bot that reads options trade alerts from a Discord channel and places the matching orders in the client's own brokerage account through the broker's official API.

- Client: Deshann Jackson (Upwork)
- Contract: Custom Options Alert Automation System, $30/hr, up to 40 hrs/week, accepted Nov 2, 2026 with a $300 starting offer
- Phase 1 estimate: about 60 hours, $1,800, with extra hours or costs needing the client's prior approval
- Build and test on a private test Discord server, then paper trading, then small live positions

## Client requirements

The client wants full automation of the lead trader's alerts: entries, trims, reloads, stop adjustments and exits, all within risk limits he sets.

**Alert monitoring**

- Watch one designated Discord channel for new alerts.
- Develop on a private test server, not the live group.

**Alert reading (AI-assisted)**

- Extract ticker, call or put, strike, expiry and entry price.
- Recognise follow-ups: trim, reload, move stop loss (including to breakeven), all out.
- Use OpenAI for free-text parsing, then validate against live option chain data before any order is placed.

**Broker integration**

- Webull is his preference; Charles Schwab (Thinkorswim) is acceptable if more reliable. He wants a recommendation based on what the official API supports.
- Official API only, with API keys and no stored login passwords.
- Structured so a second broker can be added later without rebuilding the bot.

**Position sizing and orders**

- Size from account balance and his risk settings.
- Limit orders with a maximum price allowance above the alert price.
- Automatic stop loss on every position.
- Partial profit-taking at set gain levels (for example every 10%), per his rules.
- Handle several open positions at once, calls and puts.

## Trading rules, safety controls and testing

The client gave these starting numbers for paper trading; live values get rescaled to his real account balance.

| Rule | Client's value |
| --- | --- |
| Simulated starting account | $25,000 |
| Maximum position size | $5,000 |
| Profit targets | 10-20% |
| Stop loss | 15% |
| Daily loss limit | $1,000, then automatic pause |
| Daily profit target | $1,000 (behaviour at the target not defined) |
| Instruments | Calls and puts |
| Concurrency | Multiple open positions |

**Safety controls (client confirmed all must be fully implemented)**

- Duplicate order prevention
- Daily loss limit with automatic pause
- Maximum open position limit
- Error handling and order status checks
- Regular sync between the bot's records and real broker positions
- Manual pause or stop

**Tracking and notifications**

- Trade log with entry, exit and profit/loss per trade
- Basic performance summary
- Notifications when orders are placed, filled, rejected or the bot pauses

**Testing**

- Replay past alert samples
- Paper trading or a broker test account
- Small-position live test before full use

## Commercial terms and delivery

You agreed in writing to the client's seven confirmation points, so these are the commitments to build against.

- Phase 1 budget: about 60 hours at $30/hr, $1,800. Extra hours or costs need his approval first.
- The 60 hours must cover development, integration, testing, troubleshooting and delivery of a working Phase 1 system.
- He asked for an estimated completion timeline. None has been given yet.
- After payment he gets full source code ownership, documentation and instructions to run and maintain it himself.
- Billing is weekly with hours tracked hourly through the Upwork Time Tracker, capped at 40 hrs/week.
- He wants the design to accept more brokers later without a rebuild.
- He mentioned further projects if Phase 1 goes well.
- Early on he said the development budget was still being arranged. He has started with a $300 offer.

## Credentials and inputs needed from the client

You need eleven things before the build can be tested end to end, and the Discord access and broker API approval take the longest.

| # | What to ask for | Why | Notes |
| --- | --- | --- | --- |
| 1 | Final broker decision (Webull or Schwab) | Decides the adapter and the approval path | Give him your recommendation from the stack section |
| 2 | Broker developer API App Key and App Secret | Place and manage orders | Webull approval is typically 1-2 business days; Schwab needs two separate approvals |
| 3 | Paper or test environment access | Safe testing before live | Webull has a test environment; confirm for Schwab |
| 4 | Account ID of the account to trade | Orders must target the right account | Not his login password |
| 5 | Schwab only: one-time browser login, repeated every 7 days | Refresh token expires weekly | He must be reachable weekly, or choose Webull |
| 6 | OpenAI API key | Parse free-text alerts | Ask for a project key with a monthly spend limit |
| 7 | Discord access: bot token, server ID, channel ID | Read the alert channel | See the warning below |
| 8 | 20-30 real alerts including every follow-up type | Build and test the parser | Copied text plus screenshots, with the original formatting |
| 9 | Written trading rules sheet | Remove guesswork in risk logic | Use the questions in the next section |
| 10 | Notification channel (Discord DM, Telegram, email) and its token | Order and pause alerts | Pick one for Phase 1 |
| 11 | Where it will run (his PC or a VPS) and who pays | Always-on operation | VPS login or a cloud account he owns |

**Discord warning.** Read alerts only through a proper Discord bot added by a server admin, or through Discord's channel following if the source is an announcement channel. Logging in with a personal user token breaks Discord's rules and risks his account being banned.

**How secrets should travel.** Never send keys in Upwork chat or screenshots. Have him paste them into the server's environment file himself, or share through a password manager link, then rotate them at handoff.

## Questions to ask the client

Send these in one message; questions 1 to 8 and 14 block the design, so get those answered before you build.

1. **Alert source access.** Whose Discord server is it, and can an admin add a bot to the alert channel? Is the lead trader fine with the alerts being read automatically?
2. **Alert format.** Plain text, embeds, images or screenshots? Are alerts edited after posting, or do follow-ups arrive as replies?
3. **Alert scope.** Does the lead post only single-leg long calls and puts, or also spreads, shares, futures or several tickers in one message? What should the bot ignore?
4. **Linking follow-ups.** How does a "trim" or "all out" map to an entry when two positions share a ticker: reply thread, same strike, or the latest one?
5. **Position size.** Is $5,000 the cap on premium paid per trade? Is size fixed dollars, a percent of balance, or hinted by the lead ("small", "half size")?
6. **Entry price allowance.** What exact maximum above the alert price, in percent or dollars? If the order is unfilled after a set time, cancel, chase or skip?
7. **Stop loss.** Is the 15% measured on the option premium? Should the stop sit at the broker, or should the bot watch price and sell, which needs it always running?
8. **Scale-outs.** What exact profit-taking schedule between +10% and +20%? How much does a lead's "trim" sell? What does "reload" add, and is there a cap?
9. **Breakeven.** Does "move stop to breakeven" mean the average entry price on the remaining contracts?
10. **Conflicts.** If the lead says "all out" while his own rules say hold, or the reverse, which wins?
11. **Daily loss limit.** Does the $1,000 include unrealised losses? When hit, close open positions or only block new entries? Does it reset next day by itself?
12. **Daily profit target.** At $1,000, should the bot stop trading or only notify him?
13. **Limits and hours.** Max open positions, max trades per day, whether same-day-expiry options are allowed, the trading window, and any end-of-day close-out.
14. **Broker and account.** Final broker? Cash or margin account, options approval level, real balance, and when does he go live? Do day-trading rules apply at his size?
15. **Market data.** Does his broker plan give live option quotes through the API, or must he buy a market data subscription?
16. **Hosting.** Will the bot run on his computer or a cloud server, and who owns and pays for it?
17. **Control and notifications.** Where should notifications go, and how does he pause or resume: a Discord command, a button, a dashboard?
18. **Interface.** He did not ask for a UI. Will he approve a Next.js dashboard as Phase 1b (about 20 to 25 extra hours), or should we stay with logs, a summary and notifications?
19. **Acceptance.** What counts as done: for example a set number of paper-trading days with no duplicate or missed orders, plus parser accuracy on his sample alerts?
20. **Timeline and funding.** Target finish date, and how will the rest of the budget be released: milestone payments through Upwork?

## Recommended stack and architecture

Build a Python backend for the trading path plus a Next.js dashboard so the client can watch everything live; the dashboard only reads data, so it never slows trading.

&#91;embedded content: bot architecture · 10 components\]

An alert flows from Discord through parsing and chain validation into the risk engine, and only then to the broker. The position manager watches fills, stops and scale-outs and keeps the bot in sync with the broker.

| Layer | Choice | Why |
| --- | --- | --- |
| Language | Python 3.12 with asyncio | Webull's official SDK is Python, and Schwab has maintained Python clients |
| Discord | discord.py bot on the gateway websocket | Messages are pushed in real time, no polling delay |
| Alert parsing | Rules first, OpenAI only for unclear text, JSON output checked by Pydantic | Common alerts parse instantly; an LLM call adds roughly a second or two |
| Validation | Match the parsed contract against the live option chain before ordering | Required by the scope |
| Control API | FastAPI with health, status, pause and resume endpoints only | Small surface, easy to protect |
| Storage | SQLAlchemy with Alembic migrations; SQLite in Phase 1, Postgres later if needed | Trade log, open positions, processed Discord message IDs for duplicate prevention |
| Notifications | Discord webhook or Telegram | Simplest to build and test |
| Hosting | One always-on process under Docker or systemd on a small VPS | Stops, scale-outs and broker sync need the bot running |
| Frontend | Next.js (React, TypeScript, Tailwind) dashboard: live view, pause and resume, settings | See below |

**Next.js plus FastAPI?** This is now the plan. It adds a second deployment and a login to secure, roughly 20 to 25 hours by my estimate, which sits outside the 60-hour budget the client approved. See the dashboard section below.

**Webull or Schwab?** Recommend Webull for Phase 1. It is his preference, its official OpenAPI has Python SDKs and a test environment, and paper trading is reachable through the API. Schwab supports stocks and options but needs two separate access approvals and a manual browser login every 7 days when the refresh token expires, which clashes with a bot meant to run unattended. Keep a broker adapter interface so Schwab can be added later without rebuilding. In your first two hours, confirm in Webull's current docs that option stop orders, modify and cancel work as the plan assumes.

## Build plan

Phase 1 fits the 60 hours in six phases, each ending at a test gate. The hour split is my estimate and assumes the client answers quickly. The dashboard is a seventh phase of about 20 to 25 hours on top, covered in the next section.

&#91;embedded content: build roadmap · 6 phases, 6 gates\]

Each diamond is a hard stop: if the gate fails, fix it before starting the next phase.

At 40 hours a week the work is about a week and a half of effort. Quote the client two to three weeks from the day broker approval and Discord access land, because approvals, replies and paper-run days are calendar time, not your hours.

## Dashboard (frontend) plan

The client never mentioned a web app, desktop app or any UI preference, so the frontend is our choice: a private web dashboard that lets him watch and control the bot end to end.

| Page | What he sees | Data from |
| --- | --- | --- |
| Overview | Bot status, today's profit/loss against the $1,000 limits, open positions, pause and resume button | Risk state, positions |
| Live alerts | Each Discord alert with parsed ticker, strike, expiry, and whether it was ordered or rejected | Alerts |
| Positions | Entry price, current price, stop level, scale-outs done | Positions, broker sync |
| Orders | Placed, filled and rejected orders with reasons | Orders |
| Trade history | Entry, exit and profit/loss per trade, plus the performance summary | Trade log |
| Settings | Position cap, stop %, daily limits, paper or live mode, with a change history | Config |
| Health | Errors, last broker sync, last heartbeat | Logs |

**Frontend stack.** Next.js (App Router) with TypeScript, Tailwind and shadcn/ui, Recharts for charts, and live updates over server-sent events from FastAPI. The dashboard talks only to the FastAPI API and never to the database directly.

**Security.** Single-user login with a session cookie, HTTPS only, no public signup, and the live-mode switch needs a confirmation step.

**Hours (my estimate).** About 5 for API endpoints, 12 for the pages, 4 for login and deployment, so 20 to 25 in total. With the 60 hours of backend work that is roughly 80 to 85 hours.

**Budget.** The client approved 60 hours and said extra hours need his prior approval. Get written approval for the dashboard as Phase 1b, or quote it separately, before you log those hours. If he declines, build the backend first and add a thin read-only status page only if time remains.

## Risks and how to handle them

The main risks are scope creep inside a fixed 60 hours, access delays, and an automated bot trading real money.

- **Fixed-hours scope.** You accepted all seven of his confirmations, including that 60 hours covers everything. Log hours daily, send a short weekly update, and get written approval before extra hours. A dashboard, a second broker or new order types go into a Phase 2 quote.
- **Access delays.** Broker API approval and Discord bot permission are outside your control. Start both on day one and note them in your updates when they stall the work.
- **Funding.** He started with $300 and earlier said the budget was still being arranged. Agree how each week's billing is funded and pause work when the funded amount is used.
- **Real-money bugs.** A duplicate or wrong-size order costs him money. Keep paper trading first, a hard position-size cap in code and a kill switch, and consider a no-guarantee line in the handoff notes.
- **Parser mistakes.** An LLM can misread an alert. Check every parsed trade against the live chain and the risk limits, and notify instead of guessing when unsure.
- **Discord rules.** Reading a group's channel automatically may break that server's rules, and personal-token scripts break Discord's. Get admin permission (question 1).
- **Schwab weekly login.** Only matters if Schwab is chosen; a bot left unattended for over 7 days stops working until he logs in again.

## Sources

Broker details come from search results read on Nov 3, 2026. Confirm them in each broker's official developer docs before committing.

- [Webull API guide (DEV Community)](https://dev.to/zuplo/webull-api-guide-endpoints-authentication-python-sdks-3a82)
- [Webull OpenAPI overview (Zuplo)](https://zuplo.com/learning-center/webull-api)
- [Webull paper trading with OpenAPI, July 21, 2026 (Barchart)](https://www.barchart.com/story/news/3382513/webull-unveils-enhanced-paper-trading-experience-with-professional-grade-and-openapi-multi-asset-simulation)
- [Schwab Trader API access and 7-day token (TradersPost)](https://blog.traderspost.io/article/thinkorswim-api)
- [Schwab integration notes (Lumibot)](https://lumibot.lumiwealth.com/brokers.schwab.html)
