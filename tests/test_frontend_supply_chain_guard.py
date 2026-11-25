"""Guard against the obfuscated frontend startup payload returning.

The payload was appended to frontend/init and frontend/postcss.config.mjs
(commit 30ce92c). It fetched and evaluated remote JavaScript. These checks
keep the build path free of it: no init hook, no obfuscated markers in the
configs Next.js loads automatically.
"""
from pathlib import Path

FRONTEND = Path(__file__).resolve().parents[1] / "discordTradingbot" / "frontend"

PAYLOAD_MARKERS = ("var z =", "_0x", "blockscout", "spawnNodeScript", "NX=[", "SX=[")


def test_init_hook_is_removed_and_not_invoked():
    assert not (FRONTEND / "init").exists(), "frontend/init must not exist"
    package_json = (FRONTEND / "package.json").read_text()
    assert "node init" not in package_json


def test_loaded_configs_have_no_payload():
    for name in ("postcss.config.mjs", "next.config.mjs", "package.json"):
        text = (FRONTEND / name).read_text()
        for marker in PAYLOAD_MARKERS:
            assert marker not in text, f"{marker!r} found in {name}"


def test_postcss_config_is_only_the_tailwind_plugin():
    text = (FRONTEND / "postcss.config.mjs").read_text()
    assert "@tailwindcss/postcss" in text
    assert "eval" not in text
    assert "http" not in text
    assert "child_process" not in text
