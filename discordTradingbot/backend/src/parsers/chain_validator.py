from datetime import datetime, timezone
from decimal import Decimal
from src.models.schemas import Contract, OptionQuote


def validate_contract(contract: Contract, chain: list[OptionQuote], *, max_spread=Decimal('.20'), max_age=30, now=None) -> OptionQuote:
    now = now or datetime.now(timezone.utc)
    if contract.expiry < now.date():
        raise ValueError('Expired contract')
    quote = next((q for q in chain if q.contract.key == contract.key), None)
    if quote is None:
        raise ValueError('Contract not found in option chain')
    age = (now - quote.timestamp).total_seconds()
    if age < -5 or age > max_age:
        raise ValueError('Stale or future quote')
    if (quote.ask - quote.bid) / quote.ask > max_spread:
        raise ValueError('Option spread exceeds tolerance')
    return quote
