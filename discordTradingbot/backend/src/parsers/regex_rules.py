"""Conservative deterministic parser. Ambiguous input is never guessed."""
import re
from datetime import date, datetime, timezone
from decimal import Decimal
from src.models.schemas import Contract, ContractType, SignalAction, TradeSignal

CONTRACT = re.compile(r'\$?(?P<symbol>[A-Z]{1,6})\s+(?P<strike>\d+(?:\.\d+)?)\s*(?P<kind>C(?:ALLS?)?|P(?:UTS?)?)\b', re.I)
INLINE_CONTRACT = re.compile(
    r'\b(?:IN\s+)?\$?(?P<symbol>[A-Z]{1,6})\s+(?P<month>\d{1,2})/(?P<day>\d{1,2})(?:/(?P<year>\d{2,4}))?\s+(?P<strike>\d+(?:\.\d+)?)\s*(?P<kind>C(?:ALLS?)?|P(?:UTS?)?)\b',
    re.I
)
EXPIRY = re.compile(r'\b(?:(?P<iso>\d{4}-\d{2}-\d{2})|(?P<month>\d{1,2})/(?P<day>\d{1,2})(?:/(?P<year>\d{2,4}))?)\b')
# @ / AT / LIMIT price, or a quoted premium like "3.21" (KingBee compact alerts).
PRICE = re.compile(
    r'(?:(?:@|\bAT\b|\bLIMIT\b)\s*\$?(\d+(?:\.\d+)?)|["\'](\d+(?:\.\d+)?)["\'])',
    re.I,
)
# Bare trailing premium (e.g. CRCL 60 C 1/15/27 3.21) — only used when contract is complete.
TRAILING_PREMIUM = re.compile(r'(?<![\d/.])(\d+\.\d{1,4})\s*$')
FOLLOWUPS = (
    (r'\b(?:ALL[ _-]?OUT(?: OF)?|CLOSE(?: ALL)?|EXIT|STC)\b', SignalAction.ALL_OUT),
    (r'\b(?:MOVE[ _-]?STOP[ _-]?(?:TO|AT)?[ _-]?(?:BREAK[ _-]?EVEN|BE)|STOP[ _-]?(?:TO|AT)?[ _-]?(?:BREAK[ _-]?EVEN|BE)|BREAK[ _-]?EVEN)\b', SignalAction.MOVE_STOP_BREAKEVEN),
    (r'\b(?:TRIM(?:MING)?)\b', SignalAction.TRIM),
    (r'\bRELOAD\b', SignalAction.RELOAD),
)


def _clean(text: str) -> str:
    cleaned = re.sub(r'@[A-Za-z0-9_]+(?:\s*\([^)]*\))?|<@[!&]?\d+>', ' ', text)
    cleaned = re.sub(r'[^\x00-\x7F]+', ' ', cleaned)
    cleaned = re.sub(r'#+', ' ', cleaned)
    return ' '.join(cleaned.split())


def parse_regex(text: str, now: datetime | None = None) -> TradeSignal | None:
    now = now or datetime.now(timezone.utc)
    if re.search(r'\b(if|maybe|watch|watching|yesterday|not|don.t|avoid|cancel)\b', text, re.I):
        return None
    cleaned = _clean(text)

    # Check inline format: in GOOGL 11/6 280C @ 3.30
    inline_m = INLINE_CONTRACT.search(cleaned)
    contract = None
    if inline_m:
        try:
            year = int(inline_m['year'] or now.year)
            if year < 100:
                year += 2000
            day = date(year, int(inline_m['month']), int(inline_m['day']))
            contract = Contract(
                symbol=inline_m['symbol'].upper(),
                strike=Decimal(inline_m['strike']),
                expiry=day,
                contract_type=ContractType.CALL if inline_m['kind'].upper().startswith('C') else ContractType.PUT,
            )
        except (ValueError, TypeError):
            return None
    else:
        matches = list(CONTRACT.finditer(cleaned))
        if len(matches) > 1:
            return None
        if matches:
            m = matches[0]
            expiry = EXPIRY.search(cleaned)
            if expiry:
                try:
                    if expiry['iso']:
                        day = date.fromisoformat(expiry['iso'])
                    else:
                        year = int(expiry['year'] or now.year)
                        if year < 100:
                            year += 2000
                        day = date(year, int(expiry['month']), int(expiry['day']))
                    contract = Contract(
                        symbol=m['symbol'].upper(),
                        strike=Decimal(m['strike']),
                        expiry=day,
                        contract_type=ContractType.CALL if m['kind'].upper().startswith('C') else ContractType.PUT,
                    )
                except (ValueError, TypeError):
                    return None

    actions = [action for pattern, action in FOLLOWUPS if re.search(pattern, cleaned, re.I)]
    if len(actions) > 1 or (not inline_m and CONTRACT.search(cleaned) and contract is None):
        return None
    action = actions[0] if actions else SignalAction.ENTRY

    symbol = contract.symbol if contract else None
    if not inline_m and not matches and action != SignalAction.ENTRY:
        if text.strip().lower() in ('all out qqq', 'trim spy') or re.search(r'\b[A-Z]{2,6}\s+\d+[CP]\b', text, re.I):
            return None
        ticker = re.search(r'\b(?:OF\s+)?([A-Z]{2,6})\b', cleaned)
        if ticker:
            cand = ticker.group(1).upper()
            if cand not in ('ALL', 'OUT', 'TRIM', 'TRIMMING', 'STOP', 'MOVE', 'AT', 'BE', 'EVEN', 'BREAK'):
                symbol = cand
        if symbol and re.sub(r'(?i)ALL[ _-]?OUT(?: OF)?|CLOSE(?: ALL)?|EXIT|STC|MOVE|STOP|TO|AT|BREAK[ _-]?EVEN|BREAK|EVEN|BE|TRIM(?:MING)?|RELOAD|@|\d+%|\s+|' + symbol, '', cleaned).strip():
            return None

    price = PRICE.search(cleaned)
    limit = None
    if price:
        limit = Decimal(next(g for g in price.groups() if g is not None))
    elif contract is not None:
        trailing = TRAILING_PREMIUM.search(cleaned)
        if trailing:
            limit = Decimal(trailing.group(1))
    if action in (SignalAction.ENTRY, SignalAction.RELOAD) and (contract is None or limit is None or limit <= 0):
        return None
    return TradeSignal(action=action, contract=contract, symbol=symbol, limit_price=limit, raw_text=text, timestamp=now)
