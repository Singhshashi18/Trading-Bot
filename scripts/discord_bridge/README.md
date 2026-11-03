# Ticket 05: Discord ingestion bridge

This branch implements the supplied Ticket 05 prompt. The referenced master
plan, architecture and ticket files were absent in the starting checkout.
No trading engine or broker execution is included.

## Run and integrate

From the repository root (Python 3.12+), configure `API_TOKEN` in the local
`.env` first (see `docs/USER_MANUAL.md`):

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn src.main:app --app-dir discordTradingbot/backend --host 127.0.0.1 --port 8000 --workers 1
```

Core-engine integration: `src.api.routes.create_app()` is the composed
application; for an isolated queue-only test use `src.api.ingest.create_app()` and add the engine routes to the
returned FastAPI application.
A single engine consumer drains `app.state.ingestion.get_nowait()` (raises
`queue.Empty`). FIFO order is submission order. This is an in-memory queue:
restart loses pending alerts and fingerprints. Run one worker only. Do not enable
live trading until the core worker, persistence and risk checks exist.

POST `/api/ingest/alert` accepts:

```json
{"source":"discord","channel_id":"123","author":"analyst","raw_text":"BUY SPY","timestamp":"2026-11-03T12:00:00Z"}
```

Responses: 202 queued with SHA-256 ID, 409 duplicate, 422 invalid payload,
503 full queue/dedup cache. Fingerprint includes source, channel, author and text;
it excludes timestamp. Identical legitimate repeated text within 300 seconds is
also suppressed. Queue capacity is 1000; dedup cache is bounded to 10000 and
rejects new alerts rather than silently evicting live fingerprints.
Bind only to loopback. The composed application requires `Authorization: Bearer`
with `API_TOKEN` for ingestion and controls. The isolated Ticket 05 ingestion app
is unauthenticated and intended for tests only; do not deploy it for trading.

## A: browser userscript

Install `capture.user.js` in a userscript manager supporting
`GM_xmlhttpRequest`. Set `CHANNEL_ID` to the exact permitted channel. Open that
channel in an already signed-in Discord browser tab. No token extraction, login
automation, or bot invitation is used. Userscript transport avoids Discord page
CSP restrictions on direct loopback fetch; grant only the declared localhost
connection permission.

Existing visible history is skipped at attachment. Newly rendered messages must
be less than 30 seconds old; older history is ignored. Text messages are
captured; embeds, attachments and edits are not supported. Browser DOM selectors
can change. Check the console and the received payload before relying on it.
Grouped messages lacking author metadata are skipped with a console error. Keep the
browser open on the target channel. There is no durable replay or retry after
failed delivery. Account/server rules may restrict automated capture; confirm
permission with the room operator before enabling it.

## B: Linux desktop notifications

```sh
.venv/bin/pip install -r scripts/discord_bridge/requirements-linux.txt
.venv/bin/python -m scripts.discord_bridge.desktop_notifications --channel-id 123 --summary "EXACT SOURCE-SPECIFIC NOTIFICATION TITLE"
```

Requires a Linux graphical session with D-Bus notifications and permission to
monitor notification calls. Run on the client's desktop, not this headless server.
Windows and macOS listeners are not implemented. This method sees Discord OS
notifications only: active/muted channels may not notify, text may be truncated,
and notifications have no authoritative source channel ID. The CLI channel ID is
a configured label. Export `API_TOKEN` to authenticate delivery. The required exact `--summary` filter rejects other titles.
Only enable capture when that title uniquely identifies the intended source;
if the OS title omits the channel/server, this adapter cannot safely identify it.
Enable notifications only for the desired channel and
validate the actual notification format. Do not use this method for unattended
trading until channel and author identity can be verified. Use one capture method
at a time because their author/text formatting may differ and bypass dedup.
Delivery failure is logged and drops the alert; no guaranteed-delivery claim.

## Outbound notifications

`DiscordNotifier().notify(event, description)` supports `filled`, `trim`,
`stop_loss`, `circuit_breaker`. Supply `DISCORD_LOG_WEBHOOK_URL` from the deployment
secret store. No webhook is configured or contacted by tests. Mentions are
suppressed, descriptions bounded, HTTP errors redacted to avoid credential URLs.
The core engine must call the notifier when those events occur. HTTP failures,
including rate limits, raise a sanitized error for the caller to handle.

## Verification

```sh
.venv/bin/pytest -q
node --check scripts/discord_bridge/capture.user.js
```

Tests cover API validation, FIFO/backpressure, dedup expiry, real in-process
forwarder delivery, notification filtering and webhook payloads/errors. Live
Discord DOM, D-Bus permission, and a real webhook require client-side acceptance
checks; they have not been exercised by these tests.
