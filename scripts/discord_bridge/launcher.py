"""First-run dependency setup and interactive startup. Never stores the API token."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import venv


def main(argv=None):
    if sys.version_info < (3, 10):
        print('Install Python 3.10 or newer from python.org, then launch again.', file=sys.stderr)
        return 1
    root = Path(__file__).resolve().parents[2]
    environment = root / '.bridge-venv'
    executable = environment / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
    requirements = Path(__file__).with_name('requirements-desktop.txt')
    stamp = environment / '.requirements-version'
    signature = hashlib.sha256(requirements.read_bytes() + str(sys.version_info[:2]).encode()).hexdigest()
    try:
        if not executable.exists():
            print('First run: setting up the bridge Python environment…')
            venv.EnvBuilder(with_pip=True).create(environment)
        if not stamp.exists() or stamp.read_text() != signature:
            print('Installing desktop capture dependencies (internet needed on first run)…')
            subprocess.run([str(executable), '-m', 'pip', 'install', '--disable-pip-version-check', '-r', str(requirements)], check=True)
            stamp.write_text(signature)
        args = list(sys.argv[1:] if argv is None else argv)
        if '--interactive' not in args:
            args.insert(0, '--interactive')
        return subprocess.call([str(executable), '-m', 'scripts.discord_bridge.desktop_notifications', *args], cwd=root)
    except (OSError, subprocess.CalledProcessError):
        print('Setup failed. Check Python/venv installation and internet access, or use the browser extension.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
