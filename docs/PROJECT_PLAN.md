# Master Project Plan: Discord Options Alert Automation System

**Client**: Deshann Jackson (Upwork)  
**Developer**: Atul Kumar  
**Contract**: Hourly ($30/hr, up to 40 hrs/wk, 60-Hour Phase 1 Scope = $1,800)  
**Current Milestone**: $300 funded kickoff  
**Architecture**: Decoupled Ingestion Pipeline + Python 3.12 FastAPI Async Trading Engine + Next.js Dark Financial Cockpit  

---

## 1. Architectural Strategy: Decoupled Ingestion

Because Deshann is a **non-admin member** of the private Discord trading room, the system is decoupled via a standardized **Alert Ingestion API (`POST /api/ingest/alert`)**:
1. **Core Trading Engine & Dashboard (Tickets 01–04, 06–10)**:
   - Built and tested with 100% full functionality using the Ingestion API, automated alert replays, and the Web Dashboard.
   - Zero dependence on Discord server admin permissions.
2. **Discord Scraper Bridge (Ticket 05)**:
   - Dedicated worker/agent develops the local capture bridge (headless DOM observer / client bridge) to read the channel Deshann has access to and forward alerts to `POST /api/ingest/alert`.

---

## 2. Milestone Roadmap & Hard Test Gates

```mermaid
flowchart TD
    M1[Milestone 1: Project Scaffolding & Core Contracts] --> G1{Gate 1: DB & Contracts Green}
    G1 --> M2[Milestone 2: Hybrid Parser & Option Chain Validator]
    M2 --> G2{Gate 2: 100% on 30 Sample Alerts}
    G2 --> M3[Milestone 3: Risk Engine & Paper Broker]
    M3 --> G3{Gate 3: Circuit Breakers Verified}
    G3 --> M4[Milestone 4: Broker Integration - Webull Open API]
    M4 --> G4{Gate 4: Paper Order Placed on Webull}
    G4 --> M5[Milestone 5: Decoupled Ingestion & Web Dashboard]
    M5 --> G5{Gate 5: Ingestion API & Live UI Verified}
    G5 --> M6[Milestone 6: Verification & Handover]
    M6 --> G6{Gate 6: Client Sign-Off}
```

### Milestone Breakdown (60-Hour Scope)
1. **Milestone 1: Project Scaffolding & Core Data Contracts (6h)**
   - Backend Pydantic v2 domain models, SQLite async engine, `.env` settings loader, Next.js 15 + Tailwind frontend setup.
   - *Gate 1*: Database tables auto-create, tests pass.
2. **Milestone 2: Hybrid Alert Parser & Option Chain Validator (12h)**
   - 0ms Regex rule engine + OpenAI `gpt-4o-mini` structured output fallback + live option chain validation.
   - *Gate 2*: 100% accuracy on sample alert suite.
3. **Milestone 3: Risk Management Engine & Paper Trading Core (10h)**
   - Position sizing ($5k max), 15% stop-loss, 10–20% profit trims, -$1,000 daily loss circuit breaker, 4 max positions.
   - Local `PaperBroker` simulator computing virtual fills, slippage, and mark-to-market.
   - *Gate 3*: Circuit breaker halts bot upon simulated loss; duplicate order rejection verified.
4. **Milestone 4: Webull Open API Integration & Reconciliation Loop (14h)**
   - Official Webull Open API Python adapter (HMAC-SHA256 request signing).
   - Option orders placement, cancellation, and status polling.
   - 15–30s reconciliation loop syncing database with broker reality.
   - *Gate 4*: Successful paper-trade placement and fill via Webull OpenAPI.
5. **Milestone 5: Alert Ingestion API, Scraper Bridge & Web Dashboard (10h)**
   - `POST /api/ingest/alert` endpoint + FIFO async queue.
   - Scraper bridge architecture for non-admin Discord room capture.
   - Next.js 15 dark financial cockpit with live WebSocket streaming and Emergency Kill Switch.
   - *Gate 5*: Real-time alerts ingested and rendered on dashboard with sub-second latency.
6. **Milestone 6: End-to-End Verification, Documentation & Client Delivery (8h)**
   - Automated replay test harness across 30 sample alerts.
   - Docker launch script (`docker-compose up`) and step-by-step Client Deployment Guide.
   - *Gate 6*: Full source code ownership transferred to Deshann with client sign-off.
