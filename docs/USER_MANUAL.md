# Deshann's options trading cockpit

## 1. Install and configure

Install Docker Desktop (or Docker Engine with Compose v2+) on the computer that
will run the bridge. Clone this repository and open a terminal at its root.
Copy `.env.example` to `.env`. Use a password manager to generate an independent,
random API token with at least 32 URL-safe letters/numbers/underscores/hyphens.
Set `API_TOKEN` to it in the local `.env`. Keep that file private; it is ignored
by Git. Put actual credentials in your deployment secret store, never in chat,
commits, screenshots or source code. The Docker default reads your local `.env`.

Leave `ACTIVE_BROKER=paper`, `WEBULL_PAPER_TRADING=true`, and
`LIVE_TRADING_ENABLED=false` for initial verification.

Run:

```sh
./run.sh
```

Open `http://localhost:3000` and enter the API token. The token remains in the tab's
memory and is discarded on reload. API calls and WebSocket events are authenticated.
The server binds its published ports to loopback. Containers communicate through
an internal Docker network. Use HTTPS and an authenticated reverse proxy before
any remote deployment; do not publicly expose these local HTTP ports.

The services keep running after the terminal closes. Stop them with
`docker compose down`. This retains the SQLite named volume. Do not add `-v`
unless deliberately deleting the trading history. Check health with
`docker compose ps` and logs with `docker compose logs --tail=100 backend`.
Do not share rendered Compose configuration, because it contains credentials.

## 2. Understand modes and market data

`paper` is the local quote-driven simulator with a $25,000 starting balance.
It never invents prices. Send explicit `OptionQuote` records to authenticated
`POST /api/paper/quotes` from a trusted data feed, or run the replay harness for
a self-contained test. Without quotes, incoming trade alerts are rejected.
The replay uses isolated workspace-local temporary databases and does not alter
the running account. Simulator fees default to $0.03 per contract per side;
this is a test assumption, not a broker fee schedule.

`webull` with `WEBULL_PAPER_TRADING=true` uses Webull's sandbox API rather than
the local simulator. Supply approved `WEBULL_APP_KEY`, `WEBULL_APP_SECRET`,
`WEBULL_ACCOUNT_ID`, and any required `WEBULL_ACCESS_TOKEN`. Enable the account's
options and market-data permissions through Webull's developer portal. Use
`WEBULL_SIGNATURE_ALGORITHM` for the algorithm your assigned API host supports:
the SHA-256 recipe and legacy SHA-1 documentation differ. Test credentials and
host compatibility before submitting orders. Never paste keys into chat.

For live Webull, set `ACTIVE_BROKER=webull`, `WEBULL_PAPER_TRADING=false`,
`LIVE_TRADING_ENABLED=true`, and the correct live account credentials. Restart
with `./run.sh`. Check the dashboard's broker/mode badge before any capture.
Changing broker requires a restart and matching account state; it is not a
transfer of existing holdings. Use a dedicated account for app-managed positions.

For Schwab, set `ACTIVE_BROKER=schwab`, approved application credentials, account
hash and OAuth tokens. The adapter supports confidential-client OAuth, token
refresh, OCC option symbols, and an optional PKCE authorization helper.
Schwab PKCE support is not assumed for ordinary confidential-client apps; confirm
it for the registered app before enabling that optional flow. There is no
configured Schwab paper endpoint, so the live opt-in is required. A backend broker
change requires no frontend rebuild. Rotated OAuth tokens remain in memory unless
the deployment wires a secure `token_sink`; reauthorization may be required after
a restart. Do not use the adapter without validating access in your own account.

## 3. Connect Discord

Read [the bridge setup](../scripts/discord_bridge/README.md). Choose browser
capture or Linux desktop notifications. The browser userscript asks for the local
API token when attached. Set its exact source channel ID first. For desktop
capture export the same `API_TOKEN` into the script's environment and supply
both `--channel-id` and an exact source-specific `--summary`.

The client must already have legitimate access to the room. No official bot
invitation, Discord token extraction or automated login is used. Confirm the
room's permission for automated capture. Do not use a notification title that
could also identify a different channel or DM. Check raw/parsed alerts against
the original messages in paper mode. Browser embeds, attachments, edits and
messages without author metadata are not captured. Linux notification capture
requires a graphical session and may receive truncated or no notifications.
Windows/macOS adapters and their OS permission limits are described in
`../scripts/discord_bridge/CLIENT_SETUP.md`; the browser extension is recommended.

The original ingestion FIFO is in memory; accepted alerts can be lost on restart.
Durable trade, position, dedup and audit records are separate. There is no reliable
Discord replay. Do not treat this capture mechanism as a guaranteed-delivery feed.

## 4. Daily operation

- Verify the mode, account equity, cash and state before enabling capture.
- Entries require an unexpired, quoted option; stale quotes and wide entry
  spreads reject the trade. Conversational parsing uses `gpt-4o-mini` only when
  `OPENAI_API_KEY` is configured. Unsupported/ambiguous alerts are rejected.
- Maximum exposure per contract is $5,000, with at most four open positions.
  Existing holdings and pending entries count. A fee cushion may reduce size.
- The protective stop starts 15% below average fill. At +10%, half the contracts
  (rounded down, minimum one) are sold and the remaining stop moves to breakeven.
  At +20%, the remainder is sold. A single contract exits at the first target.
- Realized plus unrealized PnL of −$1,000 or worse latches the circuit breaker.
  Pending buys are canceled and new entries remain blocked. Session realized
  PnL uses UTC dates and the app's own recorded fills, not arbitrary account
  transactions. Avoid external/manual trading in the same account.
- Pause blocks new entries; monitoring and exits remain active. Resume reverses
  a manual pause only. It cannot clear emergency, risk or reconciliation latches.
- Position controls submit Trim 50%, Breakeven Stop or Close Now. Monitor the
  execution history for confirmed fills and check the broker app if unavailable.
- Risk Settings can tighten limits but cannot exceed the hard ceilings. Existing
  stops are never widened by a settings change.

The monitor normally runs every two seconds; holdings reconciliation every 15s.
Network delays and broker rate limits can extend these intervals. Software stops
submit limit exits and cannot guarantee a fill, a price or a maximum loss.
They are not broker-native resting stop orders; an outage can prevent protection.

## 5. Emergency procedure

Click Emergency stop, type `LIQUIDATE`, and confirm. The backend latches entries
off, requests cancellation, records racing/partial fills, submits limit exits,
and checks the final broker orders/holdings snapshot. An incomplete response
lists remaining problems. Immediately inspect the broker application and close
or cancel outstanding exposure there if needed. Clicking again retries remaining
work; it does not resume entries. Do not assume a timeout means an order failed.

Emergency and safety latches survive restart. This version deliberately has no
API that clears them. A developer must reconcile broker orders, fill records,
positions and loss state before rearming a stopped account. Do not delete the
production database or edit its rows to bypass a latch. For a wholly separate
paper test account, start a new named Docker volume/project after preserving the
old volume for review.

## 6. Verification and maintenance

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.lock
.venv/bin/pytest
.venv/bin/python scripts/replay_alerts.py
cd discordTradingbot/frontend
npm ci
npm test
npm run build
```

Read [TEST_REPORT.md](TEST_REPORT.md) for the replay outcome. The fixture models
$1,050 gross losses, $1,053 with simulation fees, and a blocked subsequent entry.
See [IMPLEMENTATION_NOTES.md](IMPLEMENTATION_NOTES.md) for verification boundaries.
Back up the SQLite named volume while the services are stopped, and retain audit
records. Schema changes currently require a reviewed migration; `create_all`
does not migrate an existing table automatically.
