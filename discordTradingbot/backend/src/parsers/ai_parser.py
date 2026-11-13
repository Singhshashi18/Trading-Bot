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
        if self.client is None:
            return parse_regex(text, now)
        response = await self.client.chat.completions.parse(
            model='gpt-4o-mini', temperature=0, response_format=Extraction,
            messages=[{'role': 'system', 'content':
                f'You extract actionable options trading signals from Discord chat messages. Current date: {now.date()}. '
                'Messages like "in NVDA 11/6 185C @ 2.80" are actionable ENTRY signals. '
                'Messages like "trimming NVDA @ 15%" or "trimming GOOGL @ 10%" are actionable TRIM signals. '
                'Messages like "all out of NVDA" or "all out NVDA" are actionable ALL_OUT signals. '
                'Ignore mentions like @everyone and emojis like 🔮. '
                'Set actionable=true for ENTRY, TRIM, RELOAD, MOVE_STOP_BREAKEVEN, or ALL_OUT. '
                'Set actionable=false ONLY for pure conversational chit-chat with no ticker.'}, {'role': 'user', 'content': text}])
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
