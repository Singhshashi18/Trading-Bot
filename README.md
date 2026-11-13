# Deshann options alert automation

Local Discord capture, validated options alerts, paper/live broker adapters,
hard risk controls, persistent execution records and an authenticated dashboard.

Start with [the user manual](docs/USER_MANUAL.md): configure a private `API_TOKEN`
in your local `.env`, leave paper mode enabled, then run `./run.sh`. The dashboard
opens at `http://localhost:3000`. Docker publishes both services to loopback only.

- [Setup and operation](docs/USER_MANUAL.md)
- [Discord capture](scripts/discord_bridge/README.md)
- [Paper replay report](docs/TEST_REPORT.md)
- [Implementation boundaries and API sources](docs/IMPLEMENTATION_NOTES.md)

Verification:

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.lock
.venv/bin/pytest
.venv/bin/python scripts/replay_alerts.py
cd discordTradingbot/frontend
npm ci
npm test
npm run build
```

Live broker access and Discord capture require validation on the client's account
and desktop. The ingestion FIFO is volatile; stops depend on the running service
and market liquidity. Read the operating limitations before enabling live mode.
