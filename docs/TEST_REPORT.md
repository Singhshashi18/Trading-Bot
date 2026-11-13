# Automated paper replay report

Generated: 2026-11-05T11:27:51.888568+00:00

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
