# Pre-existing frontend startup hook — review required

Discovered while implementing pagination, 2026-11-13. The existing frontend build/dev/start scripts invoked `node init` before Next.js. That file includes a benign-looking prefix followed by an obfuscated loader. Static decoding (without evaluating the decoded code) showed HTTP(S)/Ethereum-RPC retrieval, dynamic evaluation and detached Node child execution of downloaded JavaScript. None of these operations is required for this dashboard.

The first `npm run build` in this task invoked that pre-existing hook before discovery. It is not known whether a remote payload was successfully obtained or executed. Do not assume the host or credentials were unaffected. Credentials available to that build should be treated as potentially exposed and rotated in Vault; inspect the host and own process lineage through authorized operational channels. No automatic credential rotation or unrelated process termination was performed.

Containment in this change: remove `node init &&` from the build/dev/start commands, preserve `init` for investigation, and rebuild directly with Next.js in an environment stripped of injected credentials. The deployed supervisor already invokes the Next CLI directly. This is not a declaration that the environment is clean; incident investigation and credential rotation remain outstanding. Do not execute `init` to inspect it.

## Remediation, 2026-11-25

Investigation found the same obfuscated payload appended to both `discordTradingbot/frontend/init` and `discordTradingbot/frontend/postcss.config.mjs` in every commit since `30ce92c`; the last clean PostCSS config is in `e58844e`. Because Next.js loads `postcss.config.mjs` automatically on every build/dev run, removing `node init` from the scripts alone did not remove the execution path.

Fix applied and committed locally on top of `main` (push to GitHub still pending). This is a surgical removal rather than a full revert of `ae6e7c3`: that commit also contains a legitimate, tested Webull paper quote-age fix (`config.py`, `webull.py`, `order_manager.py`, `position_monitor.py`, `tests/test_webull_adapter.py`), which a plain revert would have undone. The `package.json` trigger (`node init &&`) was already removed by `8d6d389`.

- Deleted `discordTradingbot/frontend/init` entirely; nothing references it and no script invokes it.
- Restored `postcss.config.mjs` to the clean `e58844e` content (Tailwind PostCSS plugin only).
- Added `tests/test_frontend_supply_chain_guard.py`, which fails if `init` returns, if a script invokes it, or if payload markers reappear in the configs Next.js loads.

Credential rotation and host investigation remain outstanding; this remediation does not certify the host clean.
