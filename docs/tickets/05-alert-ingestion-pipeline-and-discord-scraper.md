# 05: Alert Ingestion Pipeline & Non-Admin Discord Scraper Bridge

**What to build:**
A decoupled alert ingestion pipeline and non-admin Discord message capture bridge. 

Because the client is a **member (not an admin)** of the private Discord trading room and cannot invite a standard bot directly to that server, the trading bot architecture is decoupled from Discord. 

The core system exposes an **Alert Ingestion API (`POST /api/ingest/alert`)** and internal message queue. A separate, lightweight scraper/bridge captures messages from the channel the client has access to and posts them to the ingestion endpoint. This allows another agent or worker to build or swap the scraping method independently without touching the core trading engine, risk manager, broker, or frontend UI.

**Blocked by:** 02-hybrid-alert-parser-and-chain-validator

**Status:** complete

---

## 1. Decoupled Ingestion Architecture

```mermaid
flowchart LR
    subgraph DiscordChannel["Client's Private Discord Room (Non-Admin)"]
        A[Lead Trader Alerts]
    end

    subgraph CaptureBridge["Decoupled Capture Bridge (Isolated Worker/Agent)"]
        A -->|Captured via Bridge| B[Discord Scraper / Bridge Worker]
        B -->|HTTP POST JSON Payload| C["Ingestion Seam<br/>POST /api/ingest/alert"]
    end

    subgraph CoreBot["Trading Bot Core (Tickets 01-04, 06-10)"]
        C --> D[Deduplication & SHA-256 Hash Guard]
        D --> E[Async Message Queue FIFO]
        E --> F[Hybrid Parser & Risk Engine]
        F --> G[Broker Execution & Dashboard]
    end
```

---

## 2. Ingestion API Contract (`POST /api/ingest/alert`)

Any source (the Discord scraper agent, a test script, or a manual dashboard inject) sends:

```json
{
  "source": "discord",
  "channel_id": "123456789012345678",
  "channel_name": "options-alerts",
  "author": "LeadTrader#1234",
  "raw_text": "BTO SPY 505C 11/06 @ 2.45",
  "discord_message_id": "987654321098765432",
  "timestamp": "2026-11-03T14:30:00Z"
}
```

- **Deduplication Engine**:
  - Memory cache + persistent SQLite `processed_messages`.
  - Content hash: `sha256(raw_text.strip().lower())`.
  - Discards duplicates within 300 seconds automatically.

---

## 3. Non-Admin Discord Scraping Strategies (For Dedicated Agent)

Since Deshann cannot invite an official bot to the lead trader's server, the scraper bridge can be built using one of these isolated approaches:

1. **Option A: Headless Client Observer (Recommended for Automated Bridge)**:
   - A standalone Python script using a local user session or browser automation (Playwright / Puppeteer in headless mode) running locally on Deshann's machine where he is already logged into Discord.
   - Listens to the DOM mutations of the specific alert channel in real-time.
   - When a new message appears, it immediately sends a POST request to `http://127.0.0.1:8000/api/ingest/alert`.
   - *Advantage*: Completely transparent, runs locally on his machine, zero admin rights required on Discord.

2. **Option B: Channel Following (If Announcement Channel)**:
   - If the lead trader's alert channel is marked as an "Announcement" channel, Deshann clicks **"Follow"** and routes the feed into his own private test server where an official bot token can read it.

3. **Option C: Dashboard Quick-Inject / Clipboard Watcher (Testing & Fallback)**:
   - Built into the Web Dashboard: an input box and global hotkey allowing 1-click injection of copied alert text directly into the ingestion queue.

---

## 4. Outbound Trade Notifications (`notifications/discord_notifier.py`)

Outbound notifications (order placed, filled, trimmed, stopped out, or circuit breaker tripped) **DO NOT** need access to the private trading room. They are dispatched via a standard **Discord Webhook URL** (`DISCORD_LOG_WEBHOOK_URL`) directly into **Deshann's own private server/channel**.

## Acceptance Criteria
- [x] `POST /api/ingest/alert` endpoint implemented and verified with Pydantic validation.
- [x] Ingestion queue processes messages asynchronously without blocking API responses.
- [x] SHA-256 deduplication rejects repeated signals.
- [x] Dashboard includes a "Manual Signal Inject" card for instantaneous testing.
- [x] Standalone DiscordChatExporter CLI listener implemented in `src/listeners/cli_exporter_listener.py` with incremental watermark tracking.
- [x] Outbound trade notification embeds post cleanly to client's private webhook.
