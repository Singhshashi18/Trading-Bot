"""Build, run and clean isolated paper-only containers on random loopback ports."""
import json
import os
import subprocess
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENV = os.environ | {'API_TOKEN': 'compose-validation-test-token', 'ACTIVE_BROKER': 'paper', 'LIVE_TRADING_ENABLED': 'false', 'WEBULL_PAPER_TRADING': 'true'}
COMMAND = ['docker', 'compose', '-p', 'deshann-build-check', '-f', str(ROOT / 'docker-compose.yml'), '-f', str(ROOT / 'tests/docker-compose.smoke.yml')]


def compose(*args, capture=False):
    return subprocess.run(COMMAND + list(args), cwd=ROOT, env=ENV, check=True, text=True, capture_output=capture)


def main():
    try:
        compose('up', '--build', '--detach', '--wait', '--wait-timeout', '90')
        address = compose('port', 'frontend', '3000', capture=True).stdout.strip()
        base = 'http://' + address
        def request(path, body=None, auth=True):
            headers = {'Content-Type': 'application/json'}
            if auth:
                headers['Authorization'] = 'Bearer ' + ENV['API_TOKEN']
            req = urllib.request.Request(base + path, headers=headers, data=json.dumps(body).encode() if body is not None else None)
            with urllib.request.urlopen(req, timeout=10) as response:
                return json.load(response)
        with urllib.request.urlopen(base, timeout=10) as response:
            assert 'Your execution' in response.read().decode()
        try:
            request('/api/status', auth=False)
        except urllib.error.HTTPError as error:
            assert error.code == 401
        else:
            raise AssertionError('Unauthenticated request was accepted')
        assert request('/api/status')['paper']
        contract = {'symbol': 'SPY', 'strike': '600', 'expiry': str(datetime.now(timezone.utc).date() + timedelta(days=10)), 'contract_type': 'CALL'}
        request('/api/paper/quotes', {'contract': contract, 'bid': '1.95', 'ask': '2'})
        request('/api/ingest/alert', {'source': 'discord', 'channel_id': 'smoke', 'author': 'test',
            'raw_text': f"BUY SPY 600C {contract['expiry']} @ 2", 'timestamp': datetime.now(timezone.utc).isoformat()})
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            if request('/api/positions'):
                break
            time.sleep(.1)
        assert request('/api/positions')[0]['quantity'] == 25
        result = request('/api/control/kill-switch', {'confirm': 'LIQUIDATE'})
        assert result['complete'] and not request('/api/positions')
        subprocess.run(['node', '-e', "const socket = new WebSocket(process.env.SMOKE_WS_URL, ['trading-v1','auth.compose-validation-test-token']); const timeout = setTimeout(() => process.exit(1), 10000); socket.onopen = () => {clearTimeout(timeout); socket.close();}; socket.onerror = () => process.exit(1);"],
            env=ENV | {'SMOKE_WS_URL': 'ws://' + address + '/api/ws'}, check=True, timeout=15)
        print('PASS: container startup, dashboard, authenticated HTTP proxy, alert-to-fill, emergency exit and WebSocket proxy')
    except Exception:
        compose('logs', '--tail', '80')
        raise
    finally:
        compose('down', '--volumes', '--remove-orphans')


if __name__ == '__main__':
    main()
