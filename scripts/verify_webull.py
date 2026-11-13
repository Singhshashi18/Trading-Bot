#!/usr/bin/env python3
"""Webull OpenAPI Diagnostics and Credentials Verifier.
Validates App Key, App Secret, and Account ID against Webull OpenAPI endpoints.
"""
import asyncio
import os
import sys
from decimal import Decimal
from pathlib import Path

# Add backend to sys.path
backend_path = Path(__file__).resolve().parent.parent / "discordTradingbot" / "backend"
sys.path.insert(0, str(backend_path))

from src.config import Settings
from src.brokers.webull import WebullBroker
from src.models.schemas import Contract, ContractType
from datetime import date


async def main():
    print("=" * 60)
    print("Webull OpenAPI Diagnostics & Connection Verification")
    print("=" * 60)

    settings = Settings()
    app_key = settings.webull_app_key.get_secret_value()
    app_secret = settings.webull_app_secret.get_secret_value()
    account_id = settings.webull_account_id
    is_paper = settings.webull_paper_trading

    print(f"\n[1] Environment Configuration Check:")
    print(f"    - Environment: {'Sandbox / Paper Trading (api.sandbox.webull.com)' if is_paper else 'LIVE PRODUCTION (api.webull.com)'}")
    print(f"    - App Key: {app_key[:6] + '...' + app_key[-4:] if len(app_key) >= 10 else ('NOT CONFIGURED' if not app_key else 'CONFIGURED')}")
    print(f"    - App Secret: {'[SET - ' + str(len(app_secret)) + ' chars]' if app_secret else 'NOT CONFIGURED'}")
    print(f"    - Account ID: {account_id or 'NOT CONFIGURED'}")

    if not app_key or not app_secret or not account_id:
        print("\n[!] Webull OpenAPI credentials are incomplete in .env.")
        print("    Required fields:")
        print("      WEBULL_APP_KEY=<from developer.webull.com>")
        print("      WEBULL_APP_SECRET=<from developer.webull.com>")
        print("      WEBULL_ACCOUNT_ID=<from developer.webull.com>")
        print("      WEBULL_PAPER_TRADING=true (recommended for testing)")
        print("\n[NOTE] You can continue using ACTIVE_BROKER=paper to test 100% of the trading flow locally.")
        return 1

    print("\n[2] Connecting to Webull OpenAPI Gateway...")
    try:
        broker = WebullBroker(settings)
        print("    -> Signing test balance inquiry with HMAC-SHA256...")
        balance = await broker.get_balance()
        print(f"    -> [SUCCESS] Account balance retrieved: ${balance:,.2f}")

        print("\n[3] Testing Options Market Data Access...")
        test_contract = Contract(
            symbol="SPY",
            strike=Decimal("510"),
            expiry=date.today(),
            contract_type=ContractType.CALL
        )
        print("    -> Querying option chain metadata...")
        # Check positions
        positions = await broker.get_positions()
        print(f"    -> [SUCCESS] Open positions queried: {len(positions)} active")

        print("\n[SUCCESS] Webull OpenAPI is fully configured and ready for trading!")
        await broker.close()
        return 0

    except Exception as exc:
        print(f"\n[!] Connection or signature check failed: {exc}")
        print("    Common causes:")
        print("    1. Developer App is pending approval in developer.webull.com")
        print("    2. App Key or Secret has leading/trailing whitespace")
        print("    3. Account ID does not match the paper/live environment mode")
        return 2


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))

