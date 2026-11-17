# Current server deployment

Latest main pulled: 69f334b (2026-11-04).

- Public password gateway: http://116.202.210.102:20303
- Private FastAPI: 127.0.0.1:20301; private production Next.js: 127.0.0.1:20302.
- HTTP Basic username: deshann. Password: selected Vault API_TOKEN (never in files).
- Detached supervisor restarts crashed children; PID: project outputs/trading-supervisor.pid.
- Log: project outputs/trading-services.log (mode 600).
- Stop only this deployment: send TERM to the PID in that file.
- It survives chat closure, not a whole server reboot. Relaunch with `deployment/start_desk.sh` from a Vault-injected shell (idempotent; no-op when healthy). OS-level boot autostart (systemd user unit / crontab) cannot be installed from this slot: no sudo, and user-bus and crontab writes are denied by the server. The active safety net is the Crew Watcher "Deshann desk down - relaunch" (checks the public URL every 5 min, one alert per outage, tells the Builder chat to run `start_desk.sh`). Do not save process environments or PM2 dumps.
- Supervisor requires the backend configuration/credentials in environment. It passes `DISCORD_USER_TOKEN` in-memory to the backend only (from Vault `SECRET_DISCORD_USER_TOKEN`); the bot token is not passed, and the frontend environment gets neither Discord nor broker credentials.
- Python runtime additionally needs aiohttp for the password gateway (`pip install -r deployment/requirements.txt`).
- Webull sandbox mode; live disabled. Trading manually PAUSED at deployment. Review before resume. Manual pause is not guaranteed to persist through service restart by the upstream application.
- Webull sandbox balance response schema checked. Do not interpret sandbox balances as funded live-account balances.
- Browser/UI and API locally smoke-tested; no external-network reachability claim. No orders submitted during verification.
- Plain HTTP has no transport encryption: use a trusted SSH tunnel or supply an approved HTTPS endpoint before sending credentials over an untrusted network. No TLS certificate configured.
- Public gateway denies unauthenticated HTTP and WebSocket requests. It routes /api/ directly to backend and forwards authorized WebSockets. The upstream main contains unsafe loopback/default-token authentication shortcuts; do not expose either private upstream directly.
- Limits: shared 2 CPU / 8 GB user budget. Do not change other users' processes.

Verification: production Next build passed; 122 pytest tests passed (one dependency deprecation warning). Credentials from chat saved only to Vault; rotate them before live use.

## Capture recovery — 2026-11-12

`supervisor.py` resolves backend credentials from SECRET_* Vault environment references. PAUSE_ON_START defaults true, enforced before capture background tasks start. DEPLOY_SERVICES can be `backend,frontend` to reuse the existing gateway. Only fresh messages after startup baseline are polled; historical messages are not replayed. Native capture no longer prints private alert contents.

Deployed on this server, not committed/pushed: user-token channel access HTTP 200; integration configured; status PAUSED; synthetic diagnostic accepted (202), visible via Alerts API and received via WebSocket. This synthetic diagnostic is labelled explicitly and is not a real Discord arrival. Native poll interval approximately 15 seconds. Observe the next real channel message before claiming a live source-to-dashboard pass.

## Dashboard pagination build

To avoid changing a running build, set `NEXT_DIST_DIR=.next-pagination` for both a staged Next build and the frontend runtime. Build/start/dev now invoke Next directly; never run the preserved `init` script (see `docs/SECURITY_FINDING_INIT.md`). The current private supervisor was restarted with this staged directory. Gateway URL and private backend/frontend ports are unchanged. New `/api/pages/{alerts,orders,history,positions}` endpoints return bounded pages; legacy array endpoints remain available.
