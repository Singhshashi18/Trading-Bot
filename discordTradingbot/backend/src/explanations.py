"""Plain-English alert rejection / status notes for desk operators."""

_RULES = (
    ('No unambiguous actionable signal', 'Not a trade alert — looked like commentary; no clear buy/sell/trim instruction.'),
    ('Alert timestamp is stale or in the future', 'Alert too old — Discord timestamp outside the allowed age window.'),
    ('Stale or future quote', 'Market quote too old — waiting for a fresh broker quote.'),
    ('Option spread exceeds tolerance', 'Spread too wide — bid/ask beyond risk tolerance.'),
    ('Expired contract', 'Contract expired — cannot open a new position on this expiry.'),
    ('Contract not found in option chain', 'Contract not tradable — not found on the broker option chain.'),
    ('Option contract is missing, nonstandard or not tradable', 'Contract not tradable — missing/nonstandard option metadata.'),
    ('Requested option has no broker quote', 'Contract not tradable — broker returned no quote.'),
    ('liquidate-only', 'Liquidate-only — broker blocks new entries on this contract.'),
    ('Position not found', 'No matching open position — trim/stop/exit needs an existing holding.'),
    ('Follow-up requires exactly one unambiguous open position', 'Ambiguous position — need a clearer contract target.'),
    ('Multiple open positions', 'Ambiguous position — more than one open holding could match.'),
    ('Duplicate signal', 'Duplicate alert — same signal handled recently.'),
    ('Persistent duplicate signal', 'Duplicate alert — same signal already persisted.'),
    ('Maximum concurrent positions reached', 'Position limit reached — at max open positions.'),
    ('Insufficient position budget or cash', 'Not enough buying power / per-trade budget.'),
    ('Entries blocked:', 'Bot not accepting entries — paused, emergency stop, or latched.'),
    ('Entry pending; await broker reconciliation', 'Waiting on broker — entry still reconciling.'),
    ('Order already pending for this position', 'Order already working — wait for fill or cancel.'),
    ('No executable bid', 'No bid to exit — quote had no usable bid.'),
    ('Slippage allowance exceeded', 'Price moved too far vs alert limit.'),
    ('Live trading is disabled', 'Live trading disabled — check LIVE_TRADING_ENABLED and keys.'),
    ('Webull credentials', 'Webull credentials incomplete — need App Key / Account ID.'),
    ('Webull connection', 'Webull connection error — check network / API host.'),
    ('Webull:', 'Webull rejected the request — see broker message.'),
)


def humanize_alert_note(detail: str) -> str:
    text = (detail or '').strip()
    if not text:
        return 'No additional detail stored.'
    for needle, plain in _RULES:
        if needle.lower() in text.lower():
            if plain.lower() in text.lower():
                return text
            return f'{plain} (engine: {text})'
    return text
