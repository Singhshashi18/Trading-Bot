"""Build a credential-free client ZIP with a fixed allowlist."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[2]
BRIDGE = Path(__file__).resolve().parent
FILES = [
    'CLIENT_SETUP.md', 'desktop_notifications.py', 'native_sources.py',
    'mac_notification_snapshot.js', 'forwarder.py', 'launcher.py',
    'requirements-desktop.txt', 'start_bridge.bat', 'start_bridge.sh', 'start_bridge.command',
    *['chrome_extension/' + name for name in (
        'manifest.json', 'background.js', 'content.js', 'protocol.js', 'popup.html', 'popup.css', 'popup.js', 'package.json')],
]


def build(destination):
    destination = Path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(destination, 'w', compression=ZIP_DEFLATED) as archive:
        for name in FILES:
            source = BRIDGE / name
            relative = 'deshann-discord-bridge/scripts/discord_bridge/' + name
            info = ZipInfo.from_file(source, arcname=relative)
            archive.writestr(info, source.read_bytes(), compress_type=ZIP_DEFLATED)
        archive.writestr('deshann-discord-bridge/CLIENT_SETUP.md', (BRIDGE / 'CLIENT_SETUP.md').read_bytes())
    return destination


if __name__ == '__main__':
    print(build(ROOT / 'bridge-client-dist/deshann-discord-bridge.zip'))
