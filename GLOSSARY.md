# Domain Glossary: Discord Trading Bot

This document establishes the ubiquitous language and domain concepts for the Discord Trading Bot project.

## Core Terms

- **Discord Trading Bot**: The overarching system providing automated signal listening, trade execution, and user management via Discord and a web dashboard.
- **Signal**: An alert or trade trigger parsed from Discord channels, webhooks, or technical analysis indicators.
- **Order / Execution**: A buy/sell action dispatched to a broker or cryptocurrency/stock exchange.
- **Risk Management**: Rules controlling stop loss, take profit, position sizing, and maximum drawdown per trade/account.
- **Backend Service (`discordTradingbot/backend`)**: The core server handling Discord bot gateway events, API connections, order execution, database storage, and webhook processing.
- **Frontend Dashboard (`discordTradingbot/frontend`)**: The client interface for monitoring bot status, viewing trade logs, adjusting strategies, and configuring credentials.
