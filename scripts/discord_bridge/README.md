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
For conditional Windows/macOS support and client launchers, see CLIENT_SETUP.md. This method sees Discord OS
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

## Client packaging (Chrome/Edge, Windows, macOS)

Start with [CLIENT_SETUP.md](CLIENT_SETUP.md). The Manifest V3 extension needs no
Tampermonkey and routes authenticated loopback requests through its service
worker. Its API token is stored in trusted-context-only session storage; the
Discord page/content script receives neither the token nor arbitrary-fetch access.
Only one configured channel's new, timestamped text messages are accepted.

The desktop CLI now selects Linux D-Bus, Windows WinRT or macOS visible
Notification Center Accessibility capture. Native adapters are conditional on OS
consent/capabilities; they have not been validated on Windows/macOS hardware here.
macOS cannot access another app's notification feed through UNUserNotificationCenter.
Its Accessibility reader is experimental, visible-UI-only and paper-only, because
visible cards do not provide verifiable arrival timestamps. Windows can require packaged app identity; the Python
launcher is not an MSIX installer. Use the extension when native permissions or
notification formats prevent capture. Neither reader accesses private notification
databases or Discord account internals.

`--check` calls authenticated `/api/status` and exits without listening. Every
normal startup performs the same check before requesting OS capture. The launchers
install isolated dependencies only on first use/change and prompt without saving
the token. Build a credential-free distribution with
`python scripts/discord_bridge/package_client.py`; output goes to ignored
`bridge-client-dist/`. Its fixed allowlist excludes secrets, caches and tests.

References:
[Chrome extension requests](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests),
[Microsoft listener requirements](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/app-notifications/notification-listener),
[Apple notification API](https://developer.apple.com/documentation/usernotifications/unusernotificationcenter).
