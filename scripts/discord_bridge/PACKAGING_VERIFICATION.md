# Bridge packaging verification

Branch: `feat/discord-bridge-packaging`, based on main `a3382c4`.

- Full pytest suite: **107 passed** (85 existing + 22 packaging tests).
- Extension Node test suite: **3 passed**, covering protocol/channel validation,
  service-worker routing/session-token confinement, Start/Stop interleavings,
  obsolete capture generations and DOM history/duplicate suppression.
- JavaScript syntax checks and shell launcher syntax checks pass.
- Extracted client CLI imports and `--help` work without the source repository.
- Launcher tests verify first-run install, reuse, and reinstall after dependency changes.
- Health checks exercise authenticated `/api/status` against the real in-process
  backend and verify that `--check` never starts capture or creates trades.
- ZIP allowlist test confirms only the intended client assets are included and
  macOS launcher executable permissions are retained.
- All required PyWinRT packages have compatible 3.x releases on PyPI.
- Two independent read-only reviews completed; their lifecycle, card identity,
  timeout and queued-message findings were fixed and regression-tested.

One pre-existing dependency warning remains: Starlette deprecates its httpx
TestClient integration. No test failed or was skipped.

## Native acceptance remains required

These checks ran on Linux. Windows WinRT and macOS Accessibility calls use
simulated native responses in tests. No claim is made that OS permissions, live
Discord DOM selectors, Chrome/Edge installation or macOS UI layouts were tested
on the client's computer. Windows may refuse a Python host without packaged app
identity/capability. This is a Python bootstrap launcher and unpacked extension,
not a signed MSIX or notarized macOS installer.

macOS capture reads visible Accessibility cards, cannot prove their original
arrival timestamps, and refuses to start against a live backend. Identical cards
that disappear and later reappear receive new local instance IDs; coalesced UI
notifications cannot be reliably distinguished. The extension is recommended
for Windows/Mac capture, and all capture should first be checked in paper mode.
