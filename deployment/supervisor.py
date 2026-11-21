"""Detached restart supervisor. Secrets only in process memory; no PM2 dump."""
import json
import os
import signal
import subprocess
import sys
import time
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
PYTHON = str(ROOT / '.venv/bin/python')
base = {k:v for k,v in os.environ.items() if not k.startswith('SECRET_')}
backend = dict(base)
config = ROOT / 'deployment/postgres.local.json'
if config.exists():
 backend['DATABASE_URL'] = json.loads(config.read_text())['database_url']
# Resolve selected Vault credentials only in backend process memory.
for name in ('API_TOKEN', 'OPENAI_API_KEY', 'WEBULL_APP_KEY', 'WEBULL_APP_SECRET',
             'WEBULL_ACCOUNT_ID', 'WEBULL_ACCESS_TOKEN', 'DISCORD_USER_TOKEN'):
 if os.environ.get('SECRET_' + name):
  backend[name] = os.environ['SECRET_' + name]
backend.pop('DISCORD_BOT_TOKEN', None)
backend.setdefault('PAUSE_ON_START', 'true')
backend.setdefault('DISCORD_ALERT_CHANNEL_ID', '829754942817828884,811299583803129877,776223897019219989')
frontend = {k:v for k,v in base.items() if k not in {'API_TOKEN','OPENAI_API_KEY','WEBULL_APP_KEY','WEBULL_APP_SECRET','WEBULL_ACCOUNT_ID','WEBULL_ACCESS_TOKEN','DISCORD_USER_TOKEN','DISCORD_BOT_TOKEN'}}
services = [
 ('backend', [PYTHON, '-m', 'uvicorn', 'src.main:app', '--host', '127.0.0.1', '--port', '20301', '--no-access-log'], ROOT/'discordTradingbot/backend', backend),
 ('frontend', ['node', 'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '20302'], ROOT/'discordTradingbot/frontend', frontend),
 ('gateway', [PYTHON, str(ROOT/'deployment/gateway.py')], ROOT, {'PATH':base['PATH'], 'API_TOKEN':backend['API_TOKEN']}),
]
selected = set(os.environ.get('DEPLOY_SERVICES', 'backend,frontend,gateway').split(','))
services = [service for service in services if service[0] in selected]
children = {}
running = True
def stop(*_):
 global running
 running = False
signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGINT, stop)
try:
 while running:
  for name, command, cwd, env in services:
   if name not in children or children[name].poll() is not None:
    print(f'Starting {name}', flush=True)
    children[name] = subprocess.Popen(command, cwd=cwd, env=env)
  time.sleep(5)
finally:
 for child in children.values():
  if child.poll() is None: child.terminate()
 for child in children.values():
  try: child.wait(timeout=15)
  except subprocess.TimeoutExpired: child.kill()
