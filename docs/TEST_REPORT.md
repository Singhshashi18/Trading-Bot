# Automated paper replay report

Generated: 2026-11-03T09:59:13.076240+00:00

8 / 8 replay steps passed (100%).

- profit step 1: PASS
- profit step 2: PASS
- profit step 3: PASS
- loss step 1: PASS
- loss step 2: PASS
- loss step 3: PASS
- loss step 4: PASS
- loss step 5: PASS
- Loss scenario net PnL: -1053.000000; state: PAUSED_CIRCUIT_BREAKER

Gross consecutive losses total $1,050; simulated fees make net loss $1,053. The $1,000 circuit breaker blocks the next entry.

This verifies deterministic parser → chain/quote validation → risk → paper broker → execution → SQLite. It does not certify live broker permissions, real market fills, Discord DOM capture, or deployment.

## Final automated verification

- Backend: **85 passed**, no failures. One dependency deprecation warning from Starlette's httpx TestClient integration.
- Frontend: **3 passed**; TypeScript check passes; ESLint passes with zero warnings.
- Next.js production build: passes, including its lint/type checks.
- Docker: both images build; Compose configuration validates.
- Isolated container smoke test: passes dashboard rendering, unauthorized-request rejection, authenticated HTTP proxy, alert-to-paper-fill, emergency liquidation and WebSocket proxy handshake.
- Smoke containers, network and test database volume were removed after verification. No application is left running by this task.

The runtime smoke test caught and verified fixes for non-root source ownership and the WebSocket server dependency.

GitHub's host keys were configured, but final Git operations still fail with `Permission denied (publickey)`. No available GitHub account or repository credential was selected in Vault. Pulling latest remote changes and publishing both branches remain unverified and blocked. This is not a completed GitHub publication gate or live-trading certification.
