"""Conservative deterministic parser. Ambiguous input is never guessed."""
import re
from datetime import date, datetime, timezone
from decimal import Decimal
from src.models.schemas import Contract, ContractType, SignalAction, TradeSignal

CONTRACT = re.compile(r'\$?(?P<symbol>[A-Z]{1,6})\s+(?P<strike>\d+(?:\.\d+)?)\s*(?P<kind>C(?:ALLS?)?|P(?:UTS?)?)\b', re.I)
INLINE_CONTRACT = re.compile(
    r'\b(?:(?:IN|LOADING)\s+)?\$?(?P<symbol>[A-Z]{1,6})\s+(?P<month>\d{1,2})/(?P<day>\d{1,2})(?:/(?P<year>\d{2,4}))?\s+(?P<strike>\d+(?:\.\d+)?)\s*(?P<kind>C(?:ALLS?)?|P(?:UTS?)?)\b',
    re.I,
)
EXPIRY = re.compile(r'\b(?:(?P<iso>\d{4}-\d{2}-\d{2})|(?P<month>\d{1,2})/(?P<day>\d{1,2})(?:/(?P<year>\d{2,4}))?)\b')
# @ / AT / LIMIT price, or a quoted premium like "3.21" (KingBee compact alerts).
PRICE = re.compile(
    r'(?:(?:@|\bAT\b|\bLIMIT\b)\s*\$?(\d+(?:\.\d+)?)|["\'](\d+(?:\.\d+)?)["\'])',
    re.I,
)
# Bare trailing premium (e.g. CRCL 60 C 1/15/27 3.21) — only used when contract is complete.
TRAILING_PREMIUM = re.compile(r'(?<![\d/.])(\d+\.\d{1,4})\s*$')

_MONTH = (
    r'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|'
    r'Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?'
)
_MONTH_TO_NUM = {
    'jan': 1, 'january': 1, 'feb': 2, 'february': 2, 'mar': 3, 'march': 3,
    'apr': 4, 'april': 4, 'may': 5, 'jun': 6, 'june': 6, 'jul': 7, 'july': 7,
    'aug': 8, 'august': 8, 'sep': 9, 'sept': 9, 'september': 9,
    'oct': 10, 'october': 10, 'nov': 11, 'november': 11, 'dec': 12, 'december': 12,
}
# Filled starters NVDA March 19th 170 Calls at 6.50  |  FIS March 19th 27' 27.5 Calls
MONTH_CONTRACT_SYM_FIRST = re.compile(
    rf'\b(?P<symbol>[A-Z]{{1,6}})\s+(?P<month>{_MONTH})\s+(?P<day>\d{{1,2}})(?:st|nd|rd|th)?'
    rf'(?:\s+(?P<year>\d{{2,4}})\'?)?\s+(?P<strike>\d+(?:\.\d+)?)\s*(?P<kind>C(?:ALLS?)?|P(?:UTS?)?)\b',
    re.I,
)
# Filled starter position January 15th SPY 700 Puts at 7.65
MONTH_CONTRACT_DATE_FIRST = re.compile(
    rf'\b(?P<month>{_MONTH})\s+(?P<day>\d{{1,2}})(?:st|nd|rd|th)?'
    rf'(?:\s+(?P<year>\d{{2,4}})\'?)?\s+(?P<symbol>[A-Z]{{1,6}})\s+(?P<strike>\d+(?:\.\d+)?)\s*(?P<kind>C(?:ALLS?)?|P(?:UTS?)?)\b',
    re.I,
)
MONTH_ENTRY_HINT = re.compile(r'\b(?:filled|bought|buy(?:ing)?|grabbing|loading|starters?)\b', re.I)

FOLLOWUPS = (
    (r'\b(?:ALL[ _-]?OUT(?: OF)?|CLOSE(?: ALL)?|EXIT|STC)\b', SignalAction.ALL_OUT),
    (r'\b(?:MOVE[ _-]?STOP[ _-]?(?:TO|AT)?[ _-]?(?:BREAK[ _-]?EVEN|BE)|STOP[ _-]?(?:TO|AT)?[ _-]?(?:BREAK[ _-]?EVEN|BE)|BREAK[ _-]?EVEN)\b', SignalAction.MOVE_STOP_BREAKEVEN),
    (r'\b(?:TRIM(?:MING|MED)?)\b', SignalAction.TRIM),
    (r'\bRELOAD\b', SignalAction.RELOAD),
)

# Noise stripped when validating bare ticker follow-ups (trim/all-out with trailing 585C, $+ /con notes).
FOLLOWUP_NOISE = re.compile(
    r'(?i)\bALL[ _-]?OUT(?: OF)?\b|\bCLOSE(?: ALL)?\b|\bEXIT\b|\bSTC\b|\bMOVE\b|\bSTOP\b|\bTO\b|\bAT\b|'
    r'\bBREAK[ _-]?EVEN\b|\bBREAK\b|\bEVEN\b|\bBE\b|\bTRIM(?:MING|MED)?\b|\bRELOAD\b|@|\d+%|'
    r'\b\d+(?:\.\d+)?[CP]\b|\+?\d+(?:\.\d+)?\s*dollars?(?:\s*per\s*con\w*)?|'
    r'\bper\s*con\w*\b|\brunners?\b|\bhere\b|\beveryone\b'
)


def _clean(text: str) -> str:
    cleaned = re.sub(r'@[A-Za-z0-9_]+(?:\s*\([^)]*\))?|<@[!&]?\d+>', ' ', text)
    cleaned = re.sub(r'[^\x00-\x7F]+', ' ', cleaned)
    cleaned = re.sub(r'#+', ' ', cleaned)
    return ' '.join(cleaned.split())


def _month_expiry(month_name: str, day: int, year: int | None, now: datetime) -> date:
    month = _MONTH_TO_NUM[month_name.lower()]
    if year is None:
        year = now.year
    elif year < 100:
        year += 2000
    exp = date(year, month, day)
    # Month-name alerts without an explicit year usually mean the next occurrence.
    if year == now.year and exp < now.date():
        exp = date(year + 1, month, day)
    return exp


def _contract_from_month_match(m: re.Match, now: datetime) -> Contract | None:
    try:
        year_raw = m.groupdict().get('year')
        year = int(year_raw) if year_raw else None
        return Contract(
            symbol=m['symbol'].upper(),
            strike=Decimal(m['strike']),
            expiry=_month_expiry(m['month'], int(m['day']), year, now),
            contract_type=ContractType.CALL if m['kind'].upper().startswith('C') else ContractType.PUT,
        )
    except (ValueError, TypeError, KeyError):
        return None


def parse_regex(text: str, now: datetime | None = None) -> TradeSignal | None:
    now = now or datetime.now(timezone.utc)
    if re.search(r'\b(if|maybe|watch|watching|yesterday|not|don.t|avoid|cancel)\b', text, re.I):
        return None
    cleaned = _clean(text)

    # Check inline format: in GOOGL 11/6 280C @ 3.30  /  loading SPY 11/24 709P @ 3.58
    inline_m = INLINE_CONTRACT.search(cleaned)
    contract = None
    matches: list[re.Match] = []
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
        # Ignore ordinal fragments like "19th 170 Calls" falsely matching symbol TH.
        matches = [
            m for m in CONTRACT.finditer(cleaned)
            if m['symbol'].upper() not in {'ST', 'ND', 'RD', 'TH'}
        ]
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
        if contract is None and MONTH_ENTRY_HINT.search(cleaned):
            month_m = MONTH_CONTRACT_SYM_FIRST.search(cleaned) or MONTH_CONTRACT_DATE_FIRST.search(cleaned)
            if month_m:
                contract = _contract_from_month_match(month_m, now)
                if contract is None:
                    return None

    actions = [action for pattern, action in FOLLOWUPS if re.search(pattern, cleaned, re.I)]
    if len(actions) > 1:
        return None
    if not inline_m and contract is None and any(
        m['symbol'].upper() not in {'ST', 'ND', 'RD', 'TH'} for m in CONTRACT.finditer(cleaned)
    ):
        return None
    action = actions[0] if actions else SignalAction.ENTRY

    symbol = contract.symbol if contract else None
    if not inline_m and not matches and contract is None and action != SignalAction.ENTRY:
        # Bare follow-ups like "all out qqq" / "trim spy" without size/context stay rejected.
        if text.strip().lower() in ('all out qqq', 'trim spy') or re.search(r'\b[A-Z]{2,6}\s+\d+[CP]\b', text, re.I):
            return None
        ticker = re.search(r'\b(?:OF\s+)?([A-Z]{2,6})\b', cleaned)
        if ticker:
            cand = ticker.group(1).upper()
            if cand not in ('ALL', 'OUT', 'TRIM', 'TRIMMING', 'TRIMMED', 'STOP', 'MOVE', 'AT', 'BE', 'EVEN', 'BREAK'):
                symbol = cand
        if symbol:
            remainder = FOLLOWUP_NOISE.sub(' ', cleaned)
            remainder = re.sub(re.escape(symbol), ' ', remainder, flags=re.I)
            if remainder.strip():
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
