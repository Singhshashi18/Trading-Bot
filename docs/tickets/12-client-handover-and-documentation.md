# 12: Client Handover, User Guide & Deployment Documentation

**What to build:**
Comprehensive user documentation, environment configuration manuals, Docker/local deployment scripts, and an onboarding verification checklist for Deshann Jackson to run, operate, and maintain the trading system with 100% source code ownership.

**Blocked by:** 11-alert-replay-and-paper-trading-verification

**Status:** complete

## Deliverables

### 1. Operations Guide (`docs/USER_MANUAL.md`)
- How to obtain and configure Webull Open API credentials.
- How to invite the bot to the Discord server / channel.
- How to start the bot in Paper Trading mode vs Live Trading mode.
- How to read and operate the Web Dashboard (monitoring PnL, manual trims, emergency kill switch).
- How to adjust risk parameters (account balance, max position size, stop loss %).

### 2. One-Command Launch Script (`docker-compose.yml` / `run.sh`)
- Automated containerization:
  - Backend service (FastAPI + Discord Bot + Trading Engine).
  - Frontend dashboard (Next.js / static build).
  - SQLite persistent volume.
- Launches locally with `docker-compose up -d` or standard Python virtual environment.

### 3. Verification & Sign-Off Checklist
- Completed live demonstration in paper trading mode.
- Source code repository ownership transferred to Deshann.
- All secrets rotated for client handover.

## Acceptance Criteria
- [x] Clear, non-technical instructions written for Deshann to launch and operate the bot.
- [x] Docker / launch script tested and operational.
- [x] Handover checklist prepared for final Upwork milestone approval.
