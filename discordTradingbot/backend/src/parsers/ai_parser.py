from datetime import datetime, timezone
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, ConfigDict
from src.models.schemas import Contract, TradeSignal
from src.parsers.regex_rules import parse_regex


class Extraction(BaseModel):
    model_config = ConfigDict(extra='forbid')
    actionable: bool
    action: Literal['ENTRY', 'TRIM', 'RELOAD', 'MOVE_STOP_BREAKEVEN', 'ALL_OUT']
    symbol: str | None
    strike: str | None
    expiry: str | None
    contract_type: Literal['CALL', 'PUT'] | None
    limit_price: str | None


class HybridParser:
    def __init__(self, client=None):
        self.client = client

    async def parse(self, text, now=None):
        now = now or datetime.now(timezone.utc)
        # Deterministic formats win first so compact alerts are never lost to AI caution.
        regex_hit = parse_regex(text, now)
        if regex_hit is not None:
            return regex_hit
        if self.client is None:
            return None
        response = await self.client.chat.completions.parse(
            model='gpt-4o-mini', temperature=0, response_format=Extraction,
            messages=[{'role': 'system', 'content':
                f'You extract actionable options trading signals from Discord chat messages. Current date: {now.date()}. '
                'Messages like "in NVDA 11/6 185C @ 2.80" are actionable ENTRY signals. '
                'Compact alerts like "## CRCL 60 C 1/15/27 \\"3.21\\"" or "CRCL 60 C 1/15/27 3.21" are actionable ENTRY '
                '(ticker, strike, C/P, expiry, premium) even without the words buy/in/filled. '
                'Month-name fills like "Filled starters NVDA March 19th 170 Calls at 6.50" or '
                '"Filled starter position January 15th SPY 700 Puts at 7.65" are actionable ENTRY. '
                '"loading SPY 11/24 709P @ 3.58" is ENTRY. Trim/all-out with a trailing contract tag like '
                '"trimming META @ 85%\\n585C" is still TRIM/ALL_OUT on that ticker. '
                'Messages like "trimming NVDA @ 15%" or "trimming GOOGL @ 10%" are actionable TRIM signals. '
                'Messages like "all out of NVDA" or "all out NVDA" are actionable ALL_OUT signals. '
                'Ignore mentions like @everyone and emojis like 🔮. '
                'Set actionable=true for ENTRY, TRIM, RELOAD, MOVE_STOP_BREAKEVEN, or ALL_OUT. '
                'Set actionable=false for pure conversational chit-chat, DD commentary, or price talk with no '
                'complete option contract (ticker+strike+C/P+expiry+premium for entries).'}, {'role': 'user', 'content': text}])
        result = response.choices[0].message.parsed
        if result is None or not result.actionable:
            return None
        try:
            contract = None
            if all(value is not None for value in (result.symbol, result.strike, result.expiry, result.contract_type)):
                exp = result.expiry
                if exp and '/' in exp and len(exp.split('/')) == 2:
                    p = exp.split('/')
                    exp = f"{now.year}-{int(p[0]):02d}-{int(p[1]):02d}"
                contract = Contract(symbol=result.symbol.upper(), strike=result.strike, expiry=exp, contract_type=result.contract_type)
            if result.action in ('ENTRY', 'RELOAD') and contract is None:
                return None
            clean_price = result.limit_price.replace('%', '').strip() if result.limit_price else None
            return TradeSignal(
                action=result.action,
                contract=contract,
                symbol=result.symbol.upper() if result.symbol else None,
                limit_price=Decimal(clean_price) if clean_price else None,
                raw_text=text,
                timestamp=now,
            )
        except Exception as e:
            print("PARSE ERROR:", type(e), e)
            return None
