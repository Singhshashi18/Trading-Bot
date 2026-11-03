# Master Project Plan: Discord Options Alert Automation System

**Client**: Deshann Jackson (Upwork)  
**Developer**: Atul Kumar  
**Contract**: Hourly ($30/hr, up to 40 hrs/wk, 60-Hour Phase 1 Scope = $1,800)  
**Current Milestone**: $300 funded kickoff  
**Architecture**: Python 3.12 FastAPI Async Trading Engine + Next.js / Tailwind Live Web Dashboard  

---

## 1. Plan Synthesis & Comparison Analysis

Comparing the initial draft with the Claude architecture assessment reveals critical technical and operational decisions:

| Area | Initial Assumption | Refined Decision (Approved Best Practice) |
| :--- | :--- | :--- |
| **Broker Selection** | Support both equally | **Strongly recommend Webull Open API for Phase 1.** Webull has an official Python SDK, paper trading via OpenAPI, and permanent API credentials. Schwab requires an interactive browser OAuth re-login every 7 days, which breaks unattended bot operation. |
| **Alert Parsing** | 100% LLM (OpenAI) | **Hybrid Parsing Strategy**: Regex rule engine handles standard alerts with 0ms latency & $0 cost; OpenAI (`gpt-4o-mini`) handles ambiguous/conversational alerts with structured JSON schema. |
| **Validation** | Basic syntax checks | **Live Option Chain Validation**: Every parsed contract (strike, expiry, type, price) is validated against live broker market data before any order is submitted. |
| **Discord Access** | Direct token listener | **Legitimate Bot / Webhook Only**: Must use a standard Discord bot application with admin approval, never a personal user account token (which risks account ban). |
| **Frontend Strategy** | Embedded views | **Decoupled Next.js Dashboard**: Talks via REST / WebSocket to FastAPI. Complete separation of concerns: trading engine never blocks on UI rendering. |

---

## 2. Milestone Roadmap & Hard Test Gates

Every milestone ends with a **Hard Test Gate**. No next milestone begins until the gate's automated and manual tests pass.

```mermaid
flowchart TD
    M1[Milestone 1: Contracts & Architecture Setup] --> G1{Gate 1: Schema & Environment Verified}
    G1 -->|Pass| M2[Milestone 2: Hybrid Parser & Option Chain Validator]
    G2{Gate 2: 100% Accuracy on 30 Sample Alerts} -->|Pass| M3[Milestone 3: Risk Engine & Paper Broker]
    M2 --> G2
    G3{Gate 3: All Circuit Breakers Verified} -->|Pass| M4[Milestone 4: Broker Integration - Webull OpenAPI]
    M3 --> G3
    G4{Gate 4: End-to-End Paper Trade on Webull} -->|Pass| M5[Milestone 5: Web Dashboard & Discord Alerts]
    M4 --> G4
    G5{Gate 5: Real-Time UI & Kill Switch Verified} -->|Pass| M6[Milestone 6: Verification & Handover]
    M5 --> G5
    M6 --> G6{Gate 6: Client Sign-Off & Code Delivery}
```

### Milestone Breakdown (60-Hour Core Trading Engine)
1. **Milestone 1: Project Scaffolding & Core Data Contracts (6h)**
   - Setup folder structure, Pydantic contracts, SQLite database, and `.env` configuration.
   - *Gate 1*: Clean startup, schema migrations pass, automated DB fixtures verified.
2. **Milestone 2: Hybrid Alert Parser & Option Chain Validator (12h)**
   - Regex pre-parser + OpenAI `gpt-4o-mini` structured output fallback.
   - Validation against live option chains (strike exists, spread acceptable).
   - *Gate 2*: 100% accuracy on client's 20–30 real alert samples.
3. **Milestone 3: Risk Management Engine & Paper Trading Core (10h)**
   - Position sizing ($5k max), 15% stop-loss, 10–20% profit trims, $1,000 daily loss circuit breaker.
   - Local `PaperBroker` simulator computing virtual fills, slippage, and mark-to-market.
   - *Gate 3*: Circuit breaker halts bot upon simulated loss; duplicate order rejection verified.
4. **Milestone 4: Webull Open API Integration & Reconciliation Loop (14h)**
   - Official Webull Open API Python adapter (App Key / Secret signing).
   - Option orders placement, cancellation, and status polling.
   - Periodic reconciliation loop (every 15–30s) syncing database with broker reality.
   - *Gate 4*: Successful paper-trade placement and fill via Webull OpenAPI test environment.
5. **Milestone 5: Discord Gateway & Real-Time Notification System (8h)**
   - `discord.py` gateway listener with channel filtering and hash deduplication.
   - Discord webhook embeds for Order Placed, Trimmed, Stopped Out, and Circuit Breaker.
   - *Gate 5*: Real-time alerts post to private Discord server with sub-second latency.
6. **Milestone 6: End-to-End Replay, Documentation & Client Delivery (10h)**
   - Automated replay test harness across 30 alert test cases.
   - Step-by-step Client Deployment Guide (Docker / local run).
   - Handover meeting & source code ownership delivery.
   - *Gate 6*: Client approval and sign-off on paper trading run.

*(Note: The Next.js dashboard is built concurrently or as Phase 1b web control panel, using FastAPI WebSocket streaming).*
