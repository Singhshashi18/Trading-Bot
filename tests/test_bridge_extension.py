import json
from pathlib import Path
import subprocess
import httpx
import pytest
from fastapi.testclient import TestClient
from src.api.routes import create_app
from src.config import Settings
from scripts.discord_bridge.forwarder import Forwarder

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


def test_quickstart_diagram_is_ascii():
    assert (BRIDGE / 'CLIENT_SETUP.md').read_text().isascii()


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

