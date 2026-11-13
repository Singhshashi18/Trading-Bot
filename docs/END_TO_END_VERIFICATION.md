# End-to-end verification — 2026-11-05

Revision pulled from origin/main: `7d2f47e`. Local deployment files preserved.

## Automated checks
- Full pytest: **127 passed**, one Starlette/httpx deprecation warning.
- Paper replay: **8/8 steps passed**, parser → quote/chain validation → risk → paper fills → SQLite; net simulated losses -$1,053 triggered circuit breaker and blocked the next entry.
- Chrome extension Node tests: **3 passed**.
- Frontend Vitest: **3 passed**.
- TypeScript: passed.
- Production Next.js build: passed. Docker Compose syntax: passed with Vault-injected API_TOKEN. A bare compose command fails intentionally when API_TOKEN is absent.
- Detailed build log: project `outputs/verification-build.log`.

The new `test_end_to_end_pipeline.py` exercises five separate component checks; its name alone does not prove a live Discord-to-Webull trade.

## Real service checks (read-only unless noted)
- Discord user credential: channel messages GET returned **200**, **25 messages read**; all 25 yielded a signal through regex parsing without exceptions. Contents/authors were not logged or persisted. Historical messages were NOT submitted to the trading service.
- Discord bot credential: **403**, Discord error **50001 (Missing Access)**. It cannot read this channel.
- OpenAI models authentication: **200**. One synthetic conversational message also passed the real gpt-4o-mini structured parser. No private Discord text was sent to OpenAI by this diagnostic.
- Running dashboard APIs: status/integrations/config returned **200** through authenticated gateway.
- Webull sandbox status returned a $1,000,000 balance, not the $25,000 local simulator seed. This status is NOT independent proof of broker connectivity: upstream Webull adapter has a fallback balance and suppresses some broker errors. A direct sandbox balances request succeeded during the previous launch check; no broker orders were placed in this verification.
- Trading was RUNNING at initial check despite the previous manual pause, consistent with the documented restart limitation. It was manually PAUSED again during verification. Live trading remains disabled.

## Configuration: stored versus active
No `.env` file exists; `.env.example` is a template only. Credentials are deliberately in encrypted Vault, injected into process memory, not Git or configuration files.

Stored in Vault: API_TOKEN, OPENAI_API_KEY, WEBULL_APP_KEY, WEBULL_APP_SECRET, WEBULL_ACCOUNT_ID, DISCORD_BOT_TOKEN, DISCORD_USER_TOKEN (and GitHub SSH key).

Backend environment uses API/OpenAI/Webull credentials plus the configured channel and risk limits: $5,000 max position, 15% stop, $1,000 daily loss, four positions. Broker is Webull sandbox; live disabled. DATABASE_URL and INITIAL_BALANCE are set by the launcher. Initial balance is a simulator seed, not a replacement for Webull account equity.

Both Discord tokens are deliberately **not injected into the running backend**. Its integration endpoint confirms both listeners unconfigured. Saving a token in Vault does not enable its listener or restart the backend.

## Conclusion / remaining gaps
**The software tests and isolated paper pipeline pass; continuous real Discord → Webull execution is NOT verified or enabled.** User credential channel access works, bot access does not. Enabling capture requires an explicit runtime configuration/restart (or client browser bridge), then observing a fresh alert and its lifecycle. A controlled sandbox order/fill/cancel validation remains outstanding; do not infer it from a balance response or mocked tests.

Other production concerns visible in current upstream code: authentication bypass for loopback/default test token, synthetic fallback broker balance, swallowed broker errors, integration settings that change labels without reconstructing the broker/listener, and manual pause not restored after restart. The private upstreams must remain behind the password gateway. Public gateway is plain HTTP: use an SSH tunnel/approved HTTPS and rotate credentials pasted in chat.
