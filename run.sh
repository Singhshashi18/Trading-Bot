#!/usr/bin/env sh
set -eu
cd "$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
if ! docker compose version >/dev/null 2>&1; then
  echo 'Docker Compose v2 or later is required.' >&2
  exit 1
fi
docker compose config --quiet
docker compose up --build --detach --wait
printf '%s\n' 'Dashboard: http://localhost:3000' 'Backend: http://127.0.0.1:8000' 'Use your API_TOKEN to connect. Stop with: docker compose down'
