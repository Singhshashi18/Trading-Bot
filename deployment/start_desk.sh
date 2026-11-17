#!/usr/bin/env bash
# Idempotent launcher for the Deshann trading desk (ports 20301/20302/20303).
# Safe to call repeatedly: exits 0 without changes when the desk is healthy.
# Requires Vault credentials in the environment as SECRET_* variables
# (API_TOKEN, OPENAI_API_KEY, WEBULL_*, DISCORD_USER_TOKEN). Secrets are
# passed to child processes in memory only; nothing is written to disk here.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROJECT_ROOT="$(cd "$ROOT/../.." && pwd)"
OUT="$PROJECT_ROOT/outputs"
PY="$ROOT/.venv/bin/python"
export NEXT_DIST_DIR="${NEXT_DIST_DIR:-.next-postgres}"
export BACKEND_URL="${BACKEND_URL:-http://127.0.0.1:20301}"

up() { ss -tln 2>/dev/null | grep -q "127.0.0.1:$1 " || ss -tln 2>/dev/null | grep -q "0.0.0.0:$1 "; }
if up 20303 && up 20301 && up 20302; then
  echo "desk already up (20301/20302/20303 listening)"
  exit 0
fi
if [ -z "${SECRET_API_TOKEN:-}" ]; then
  echo "SECRET_API_TOKEN missing: launch from a Vault-injected environment" >&2
  exit 1
fi
mkdir -p "$OUT"
if ! "$PY" "$ROOT/deployment/postgres_cluster.py" status >/dev/null 2>&1; then
  setsid -f bash -c "echo \$\$ > '$OUT/postgres-supervisor.pid'; exec '$PY' '$ROOT/deployment/postgres_supervisor.py'" \
    </dev/null >>"$OUT/postgres-supervisor.log" 2>&1
  sleep 5
fi
setsid -f bash -c "echo \$\$ > '$OUT/trading-supervisor.pid'; exec '$PY' '$ROOT/deployment/supervisor.py'" \
  </dev/null >>"$OUT/trading-services.log" 2>&1
echo "desk start requested; supervisors detached"
