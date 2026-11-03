"""Conservative deterministic parser. Ambiguous input is never guessed."""
import re
from datetime import date, datetime, timezone
from decimal import Decimal
from src.models.schemas import Contract, ContractType, SignalAction, TradeSignal

CONTRACT = re.compile(r'\$?(?P<symbol>[A-Z]{1,6})\s+(?P<strike>\d+(?:\.\d+)?)\s*(?P<kind>C(?:ALLS?)?|P(?:UTS?)?)\b', re.I)
EXPIRY = re.compile(r'\b(?:(?P<iso>\d{4}-\d{2}-\d{2})|(?P<month>\d{1,2})/(?P<day>\d{1,2})(?:/(?P<year>\d{2,4}))?)\b')
PRICE = re.compile(r'(?:@|\bAT\b|\bLIMIT\b)\s*\$?(\d+(?:\.\d+)?)', re.I)
FOLLOWUPS = (
    (r'\b(?:ALL[ _-]?OUT|CLOSE(?: ALL)?|EXIT|STC)\b', SignalAction.ALL_OUT),
    (r'\b(?:MOVE[ _-]?STOP[ _-]?(?:TO|AT)?[ _-]?(?:BREAK[ _-]?EVEN|BE)|STOP[ _-]?(?:TO|AT)?[ _-]?(?:BREAK[ _-]?EVEN|BE)|BREAK[ _-]?EVEN)\b', SignalAction.MOVE_STOP_BREAKEVEN),
    (r'\bTRIM\b', SignalAction.TRIM),
    (r'\bRELOAD\b', SignalAction.RELOAD),
)


def parse_regex(text: str, now: datetime | None = None) -> TradeSignal | None:
    now = now or datetime.now(timezone.utc)
    # Conditional, negated, historical or multiple-contract messages require review.
    if re.search(r'\b(if|maybe|watch|watching|yesterday|not|don.t|avoid|cancel)\b', text, re.I):
        return None
    matches = list(CONTRACT.finditer(text))
    if len(matches) > 1:
        return None
    contract = None
    if matches:
        match = matches[0]
        expiry = EXPIRY.search(text)
        if expiry:
            try:
                if expiry['iso']:
                    day = date.fromisoformat(expiry['iso'])
                else:
                    year = int(expiry['year'] or now.year)
                    if year < 100:
                        year += 2000
                    day = date(year, int(expiry['month']), int(expiry['day']))
                contract = Contract(symbol=match['symbol'].upper(), strike=Decimal(match['strike']),
                    expiry=day, contract_type=ContractType.CALL if match['kind'].upper().startswith('C') else ContractType.PUT)
            except ValueError:
                return None
    actions = [action for pattern, action in FOLLOWUPS if re.search(pattern, text, re.I)]
    if len(actions) > 1 or (matches and contract is None):
        return None
    action = actions[0] if actions else SignalAction.ENTRY
    if not matches and action != SignalAction.ENTRY and re.search(r'\b[A-Z]{2,6}\b', text, re.I) and re.sub(r'(?i)ALL[ _-]?OUT|CLOSE(?: ALL)?|EXIT|STC|MOVE|STOP|TO|AT|BREAK[ _-]?EVEN|BREAK|EVEN|BE|TRIM|RELOAD|\d+%|\s+', '', text).strip():
        return None
    price = PRICE.search(text)
    limit = Decimal(price[1]) if price else None
    if action in (SignalAction.ENTRY, SignalAction.RELOAD) and (contract is None or limit is None or limit <= 0):
        return None
    return TradeSignal(action=action, contract=contract, limit_price=limit, raw_text=text, timestamp=now)
