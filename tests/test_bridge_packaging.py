import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
import subprocess
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient
from src.api.routes import create_app
from src.config import Settings
from scripts.discord_bridge import desktop_notifications as desktop
from scripts.discord_bridge.forwarder import Forwarder
from scripts.discord_bridge.native_sources import DesktopNotice, DesktopProcessor, WindowsSource, MacSource, mac_notices

ROOT = Path(__file__).resolve().parents[1]
BRIDGE = ROOT / 'scripts/discord_bridge'


def test_manifest_is_scoped_and_all_entrypoints_exist():
    folder = BRIDGE / 'chrome_extension'
    manifest = json.loads((folder / 'manifest.json').read_text())
    assert manifest['manifest_version'] == 3
    assert manifest['permissions'] == ['storage']
    assert manifest['host_permissions'] == ['http://127.0.0.1/*']
    assert manifest['content_scripts'][0]['matches'] == ['https://discord.com/channels/*']
    assert 'externally_connectable' not in manifest
    assert (folder / manifest['background']['service_worker']).is_file()
    assert (folder / manifest['action']['default_popup']).is_file()


def test_extension_behavior_with_node():
    subprocess.run(['node', '--test', str(BRIDGE / 'chrome_extension/tests/bridge.test.mjs')], check=True)


def test_authenticated_health_check_against_real_backend(tmp_path):
    token = 'bridge-health-test-token'
    app = create_app(Settings(api_token=token, database_url=f'sqlite+aiosqlite:///{tmp_path}/test.db', _env_file=None), background=False)
    with TestClient(app) as client:
        assert Forwarder(api_token=token, client=client).check()['state'] == 'RUNNING'
        with pytest.raises(ValueError, match='refused'):
            Forwarder(api_token='wrong', client=client).check()
        assert client.get('/api/trades', headers={'Authorization': 'Bearer ' + token}).json() == []


@pytest.mark.parametrize('status,body', [(503, {}), (200, {'wrong': 'response'}), (200, ['bad'])])
def test_health_check_rejects_unavailable_or_wrong_service(status, body):
    with httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(status, json=body))) as client:
        with pytest.raises(ValueError):
            Forwarder(api_token='test', client=client).check()


def test_cli_check_does_not_start_capture(monkeypatch, capsys):
    monkeypatch.setenv('API_TOKEN', 'test')
    monkeypatch.setattr(Forwarder, 'check', lambda self: {'state': 'PAUSED'})
    async def must_not_listen(*args, **kwargs):
        raise AssertionError('Check must not start listener')
    monkeypatch.setattr(desktop, 'listen', must_not_listen)
    assert desktop.main(['--check']) == 0
    assert 'Backend connected: PAUSED' in capsys.readouterr().out


def test_cli_health_failure_returns_nonzero(monkeypatch):
    monkeypatch.setenv('API_TOKEN', 'test')
    def refused(self):
        raise ValueError('Backend refused API_TOKEN')
    monkeypatch.setattr(Forwarder, 'check', refused)
    assert desktop.main(['--check']) == 1


def test_cli_missing_token_is_actionable(monkeypatch, capsys):
    monkeypatch.delenv('API_TOKEN', raising=False)
    assert desktop.main(['--check']) == 1
    assert 'API_TOKEN is missing' in capsys.readouterr().err


@pytest.mark.asyncio
async def test_desktop_baseline_filter_freshness_and_duplicate_delivery():
    now = datetime.now(timezone.utc)
    calls = []
    sender = SimpleNamespace(send=lambda *args: calls.append(args) or True)
    processor = DesktopProcessor('123', 'Analyst (#alerts, Server)', sender, clock=lambda: now)
    def notice(key, **changes):
        fields = dict(id=key, app='Discord', title='Analyst (#alerts, Server)', text='BUY SPY', timestamp=now)
        return DesktopNotice(**(fields | changes))
    assert await processor.process([notice('existing')]) == 0
    assert await processor.process([notice('new'), notice('wrong-room', title='Other room'), notice('wrong-app', app='Mail'), notice('old', timestamp=now - timedelta(seconds=40))]) == 1
    assert len(calls) == 1
    assert await processor.process([notice('new')]) == 0
    await processor.process(None)
    assert await processor.process([notice('reopened-history')]) == 0


@pytest.mark.asyncio
async def test_windows_toast_adapter_without_native_os():
    now = datetime.now(timezone.utc)
    def toast(app, key):
        binding = SimpleNamespace(get_text_elements=lambda: [SimpleNamespace(text='Source room'), SimpleNamespace(text='BUY SPY')])
        return SimpleNamespace(id=key, creation_time=now, app_info=SimpleNamespace(display_info=SimpleNamespace(display_name=app)), notification=SimpleNamespace(visual=SimpleNamespace(get_binding=lambda name: binding)))
    class Listener:
        def get_access_status(self):
            return 1
        async def get_notifications_async(self, kinds):
            return [toast('Mail', 1), toast('Discord', 2)]
    source = WindowsSource()
    source.listener, source.access_status, source.kinds = Listener(), SimpleNamespace(ALLOWED=1), SimpleNamespace(TOAST=0)
    result = await source.read()
    assert len(result) == 1
    assert result[0].text == 'BUY SPY'
    assert result[0].timestamp == now


@pytest.mark.asyncio
async def test_windows_denied_permission_is_reported():
    class Listener:
        def get_access_status(self):
            return 0
        async def request_access_async(self):
            return 0
    source = WindowsSource()
    source.listener, source.access_status, source.kinds = Listener(), SimpleNamespace(ALLOWED=1), SimpleNamespace(TOAST=0)
    with pytest.raises(RuntimeError, match='denied'):
        await source.read()


def test_macos_requires_identifiable_discord_card():
    def card(app):
        return {'subrole': 'AXNotificationCenterAlert', 'children': [{'role': 'AXStaticText', 'value': value} for value in [app, 'Source room', 'BUY SPY']]}
    result = mac_notices({'children': [card('Mail'), card('Discord')]})
    assert len(result) == 1
    assert result[0].title == 'Source room'
    assert result[0].text == 'BUY SPY'
    assert mac_notices({'children': [{'role': 'AXStaticText', 'value': 'Discord BUY SPY'}]}) == []


def test_startup_scripts_use_launcher_and_no_credentials():
    for name in ['start_bridge.bat', 'start_bridge.sh', 'start_bridge.command']:
        assert (BRIDGE / name).is_file()
    assert 'launcher.py' in (BRIDGE / 'start_bridge.bat').read_text()
    assert 'launcher.py' in (BRIDGE / 'start_bridge.sh').read_text()
    subprocess.run(['sh', '-n', str(BRIDGE / 'start_bridge.sh')], check=True)
    subprocess.run(['sh', '-n', str(BRIDGE / 'start_bridge.command')], check=True)


def test_client_zip_contains_only_allowlisted_assets(tmp_path):
    from zipfile import ZipFile
    from scripts.discord_bridge.package_client import build, FILES
    path = build(tmp_path / 'client.zip')
    with ZipFile(path) as archive:
        names = archive.namelist()
        assert len(names) == len(FILES) + 1
        assert any(name.endswith('/chrome_extension/manifest.json') for name in names)
        assert not any('.env' in name or '__pycache__' in name or '.venv' in name or 'test' in name for name in names)
        start = archive.getinfo('deshann-discord-bridge/scripts/discord_bridge/start_bridge.command')
        assert start.external_attr >> 16 & 0o111


def test_identical_mac_card_after_dismissal_is_new():
    notice = DesktopNotice('same-content', 'Discord', 'Source room', 'BUY SPY', datetime.now(timezone.utc))
    source = MacSource()
    first = source.identify_cards([notice])[0]
    assert source.identify_cards([notice])[0].id == first.id
    source.identify_cards([])
    assert source.identify_cards([notice])[0].id != first.id


@pytest.mark.asyncio
async def test_macos_timeout_kills_reader(monkeypatch):
    import asyncio
    state = []
    class Process:
        returncode = None
        def communicate(self):
            return object()
        def kill(self):
            state.append('killed')
        async def wait(self):
            state.append('waited')
    async def create(*args, **kwargs):
        return Process()
    async def timeout(*args, **kwargs):
        raise asyncio.TimeoutError
    monkeypatch.setattr(asyncio, 'create_subprocess_exec', create)
    monkeypatch.setattr(asyncio, 'wait_for', timeout)
    with pytest.raises(RuntimeError, match='timed out'):
        await MacSource().read()
    assert state == ['killed', 'waited']


@pytest.mark.asyncio
async def test_native_snapshot_is_forwarded_in_timestamp_order():
    now = datetime.now(timezone.utc)
    calls = []
    processor = DesktopProcessor('123', 'Source', SimpleNamespace(send=lambda *args: calls.append(args[2]) or True), clock=lambda: now)
    await processor.process([])
    notices = [DesktopNotice('newer', 'Discord', 'Source', 'NEWER', now), DesktopNotice('older', 'Discord', 'Source', 'OLDER', now - timedelta(seconds=2))]
    await processor.process(notices)
    assert calls == ['OLDER', 'NEWER']


def test_quickstart_diagram_is_ascii():
    assert (BRIDGE / 'CLIENT_SETUP.md').read_text().isascii()


def test_mac_experimental_reader_cannot_start_against_live_backend(monkeypatch, capsys):
    monkeypatch.setenv('API_TOKEN', 'test')
    monkeypatch.setattr(desktop.sys, 'platform', 'darwin')
    monkeypatch.setattr(Forwarder, 'check', lambda self: {'state': 'RUNNING', 'paper': False})
    assert desktop.main(['--channel-id', '123', '--summary', 'Source']) == 1
    assert 'paper-only' in capsys.readouterr().err


def test_extracted_client_has_working_cli_imports(tmp_path):
    import sys
    from zipfile import ZipFile
    from scripts.discord_bridge.package_client import build
    archive = build(tmp_path / 'client.zip')
    with ZipFile(archive) as package:
        package.extractall(tmp_path / 'extracted')
    root = tmp_path / 'extracted/deshann-discord-bridge'
    result = subprocess.run([sys.executable, str(root / 'scripts/discord_bridge/desktop_notifications.py'), '--help'], cwd=root, capture_output=True, text=True, check=True)
    assert '--check' in result.stdout


def test_launcher_installs_once_then_reuses_environment(tmp_path, monkeypatch):
    from scripts.discord_bridge import launcher
    folder = tmp_path / 'client/scripts/discord_bridge'
    folder.mkdir(parents=True)
    requirements = folder / 'requirements-desktop.txt'
    requirements.write_text('httpx>=0.27,<1\n')
    monkeypatch.setattr(launcher, '__file__', str(folder / 'launcher.py'))
    installs, starts = [], []
    class Environment:
        def __init__(self, **kwargs):
            assert kwargs['with_pip']
        def create(self, path):
            executable = path / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
            executable.parent.mkdir(parents=True)
            executable.touch()
    monkeypatch.setattr(launcher.venv, 'EnvBuilder', Environment)
    monkeypatch.setattr(launcher.subprocess, 'run', lambda args, **kwargs: installs.append(args))
    monkeypatch.setattr(launcher.subprocess, 'call', lambda args, **kwargs: starts.append((args, kwargs['cwd'])) or 0)
    assert launcher.main(['--check']) == 0
    assert launcher.main(['--check']) == 0
    assert len(installs) == 1
    assert len(starts) == 2
    assert starts[0][0][-2:] == ['--interactive', '--check']
    assert starts[0][1] == tmp_path / 'client'
    requirements.write_text('httpx>=0.28,<1\n')
    assert launcher.main(['--check']) == 0
    assert len(installs) == 2
