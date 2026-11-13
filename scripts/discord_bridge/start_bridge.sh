#!/bin/sh
cd "$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)" || exit 1
if ! command -v python3 >/dev/null 2>&1; then
  printf '%s\n' 'Install Python 3.10 or newer from python.org, or use the browser extension.' >&2
  exit 1
fi
python3 launcher.py "$@"
result=$?
if [ -t 0 ]; then
  printf '%s' 'Press Enter to close…'
  read -r answer
fi
exit "$result"
