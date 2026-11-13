# Architecture & Technical Design: Discord Options Trading Automation

## 1. System Overview & Decoupled Ingestion Seam

Because the client is a **non-admin member** of the private Discord trading room, the system architecture completely decouples **alert ingestion** from **core trading execution and web UI**.

```mermaid
flowchart TD
    subgraph DiscordSource["Discord Alert Source (Client is Non-Admin)"]
        A[Lead Trader Alerts Channel]
    end

    subgraph ScraperWorker["Independent Scraper Agent / Bridge Worker"]
        A -->|DOM Observer / User Client Bridge| B[Discord Scraper Worker]
        B -->|HTTP POST JSON| C["Ingestion Endpoint<br/>POST /api/ingest/alert"]
    end

    subgraph BackendCore["discordTradingbot / backend Core Trading System"]
        C --> D[Deduplication & SHA-256 Hash Cache]
        D --> E[Async FIFO Message Queue]
        
        E -->|Raw Text Alert| F[Hybrid Parser Engine]
        subgraph HybridParser["Hybrid Parser Pipeline"]
            F -->|Regex 0ms| G1[Standard Syntax Parser]
            F -->|OpenAI gpt-4o-mini| G2[Structured Output JSON]
            G1 --> H[Option Chain Validator]
            G2 --> H
        end
        
        H -->|Validated Signal| I[Risk Management Engine]
        
        subgraph RiskEngine["Risk & Circuit Breakers"]
            I --> R1[Max $5k Sizing Cap]
            I --> R2[-$1,000 Daily Loss Circuit Breaker]
            I --> R3[Max 4 Concurrent Positions]
            I --> R4[Duplicate Signal Guard]
        end
        
        I -->|Risk Approved| J[Order Execution State Machine]
        
        subgraph BrokerAdapters["Modular Broker Adapters"]
            J --> K1[PaperBroker Simulator Engine]
            J --> K2[Webull Open API Adapter]
            J --> K3[Charles Schwab Adapter Scaffold]
        end
        
        K1 --> L[(SQLite Database & Audit Logs)]
        K2 --> L
        K3 --> L
        
        M[Reconciliation Loop<br/>Every 15-30s] -->|Audit Real Holdings| J
        M --> L
        
        L --> N[FastAPI WebSocket & REST Server]
    end

    subgraph FrontendUI["discordTradingbot / frontend"]
        N -->|Live PnL & Ticks| O[Next.js 15 Dark Financial Cockpit]
        O -->|Manual Trim / Breakeven / Emergency Kill Switch| N
        O -->|Manual Alert Inject Test Box| C
    end

    subgraph OutboundNotifications["Outbound Trade Embeds"]
        J -->|Order Fills / Trims / Exits| P[Discord Webhook<br/>Client's Private Notification Channel]
    end
```

---

## 2. Ingestion Seam Specification

The core trading system requires **no direct Discord gateway credentials** to function. Any process or agent can inject alerts through:
- **`POST /api/ingest/alert`**
- Payload: `source`, `channel_id`, `author`, `raw_text`, `discord_message_id`, `timestamp`.
- Allows independent development:
  1. The core trading bot, paper engine, risk manager, Webull adapter, and web dashboard can be built and tested 100% complete using sample alerts and the ingestion API.
  2. The scraper agent can independently develop the DOM/headless capture bridge to forward messages to `POST /api/ingest/alert`.

---

## 3. Core Subsystems

### 3.1 Hybrid Alert Parser (`parsers/`)
- Regex rules match standard entries (e.g. `BTO SPY 505C 11/06 @ 2.45`) in 0ms.
- Complex/conversational text falls back to OpenAI `gpt-4o-mini` with strict JSON schema.
- Cross-references real broker option chains before placing orders.

### 3.2 Risk Management Engine (`risk/`)
- Hard **-$1,000 daily loss circuit breaker** (pauses bot, halts entries).
- **$5,000 max position sizing** per trade.
- **15% automated stop-loss** and **10% & 20% staged profit trims**.
- **Max 4 concurrent open positions**.
- **SHA-256 duplicate alert deduplication** with 300s window.

### 3.3 Broker Adapters (`brokers/`)
- Abstract `BrokerBase` ensures zero rebuild when swapping between `PaperBroker`, `WebullBroker`, and `SchwabBroker`.

### 3.4 Frontend Web Cockpit (`frontend/`)
- Next.js 15, Tailwind v4, shadcn/ui.
- Real-time WebSocket connection to FastAPI.
- Anti-jitter `tabular-nums` for all real-time financial figures.
- Emergency Kill Switch with two-step confirmation.
