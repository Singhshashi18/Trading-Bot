# 05: Discord Gateway Listener & Alert Dispatcher

**What to build:**
A resilient, real-time Discord Gateway listener built with `discord.py`. Subscribes to messages in designated channels, performs message ID and SHA-256 deduplication, filters out non-alert traffic, and dispatches actionable trade signals to the order pipeline. Also handles outbound notification embeds for order events.

**Blocked by:** 02-hybrid-alert-parser-and-chain-validator

**Status:** ready-for-agent

## Technical Specifications

### 1. Gateway Client (`listeners/discord_bot.py`)
- Initializes with `discord.Client(intents=discord.Intents.default())` with `message_content=True`.
- Channels monitored: `DISCORD_ALERT_CHANNEL_IDS` (comma-separated list).
- Message Deduplication:
  - Cache of processed `message.id`.
  - Content hash `hashlib.sha256(message.content.strip().lower().encode()).hexdigest()`.
  - Discards edits unless the edit contains an explicit follow-up keyword ("trim", "stop", "out").

### 2. Outbound Embed Notifications (`notifications/discord_notifier.py`)
- Sends rich formatted embeds to `DISCORD_LOG_WEBHOOK_URL`:
  - 🟢 **Order Filled**: `SPY 505C 11/06` | Filled 10 @ $2.45 | Total Cost: $2,450 | Stop: $2.08 (-15%) | Target 1: $2.70 (+10%)
  - 🟡 **Trim Executed**: `SPY 505C` | Trimmed 5 contracts @ $2.95 (+20.4%) | Realized PnL: +$250 | Remaining: 5 contracts
  - ⚪ **Stop Moved to Breakeven**: `SPY 505C` | New Stop: $2.45 (Risk-Free)
  - 🔴 **Position Closed**: Reason: Stop Loss / Manual / All Out | Realized PnL: -$367 (-15%)
  - 🚨 **Circuit Breaker Tripped**: Daily loss reached -$1,000 | Bot PAUSED.

## Acceptance Criteria
- [ ] Connects seamlessly to Discord Gateway and handles automatic reconnects on network drop.
- [ ] Ignores all messages from unauthorized channel IDs.
- [ ] Prevents duplicate processing of repeated or edited messages.
- [ ] Embed notifications dispatch to Discord webhook with clear visual color coding.
- [ ] Integration tests simulate Discord message events and verify downstream dispatch.
