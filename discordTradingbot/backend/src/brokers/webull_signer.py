"""Webull OpenAPI v3 HMAC-SHA256 request signer and payload builders."""
import base64
import hashlib
import hmac
from decimal import Decimal
from urllib.parse import quote
from src.brokers.symbols import parse_occ
from src.models.schemas import Contract


def sign_request(path: str, params: dict, body: str | None, headers: dict, secret: str) -> str:
    """Compute Webull v3 HMAC signature over sorted query params and payload hash."""
    signing = {
        key: headers[key]
        for key in (
            'host',
            'x-app-key',
            'x-timestamp',
            'x-signature-nonce',
            'x-signature-algorithm',
            'x-signature-version',
        )
    }
    merged = dict(params) | signing
    text = path + '&' + '&'.join(f'{key}={value}' for key, value in sorted(merged.items()))
    algorithm = headers['x-signature-algorithm']
    if body is not None:
        digest = hashlib.sha256(body.encode()) if algorithm == 'HMAC-SHA256' else hashlib.md5(body.encode())
        text += '&' + digest.hexdigest().upper()
    function = hashlib.sha256 if algorithm == 'HMAC-SHA256' else hashlib.sha1
    return base64.b64encode(
        hmac.new((secret + '&').encode(), quote(text, safe='').encode(), function).digest()
    ).decode()


def leg_to_contract(leg: dict, underlying: str) -> Contract:
    """Parse Webull broker leg into standard domain Contract."""
    if Decimal(leg.get('option_contract_multiplier', '100')) != 100:
        raise ValueError('Nonstandard option multiplier')
    symbol = leg.get('symbol', underlying)
    try:
        return parse_occ(symbol)
    except ValueError:
        return Contract(
            symbol=underlying,
            expiry=leg['option_expire_date'],
            strike=leg.get('option_exercise_price', leg.get('strike_price')),
            contract_type=leg['option_type'],
        )


def build_place_order_payload(account_id: str, request) -> dict:
    """Construct Webull v3 limit or stop-loss order payload."""
    c = request.contract
    order_type = getattr(request, 'order_type', 'LIMIT') or 'LIMIT'
    order = {
        'client_order_id': request.client_order_id,
        'combo_type': 'NORMAL',
        'option_strategy': 'SINGLE',
        'instrument_type': 'OPTION',
        'symbol': c.symbol,
        'market': 'US',
        'order_type': order_type,
        'quantity': str(request.quantity),
        'side': request.side,
        'time_in_force': 'DAY',
        'support_trading_session': 'CORE',
        'entrust_type': 'QTY',
        'position_intent': 'BUY_TO_OPEN' if request.side == 'BUY' else 'SELL_TO_CLOSE',
        'legs': [
            {
                'symbol': c.symbol,
                'strike_price': str(c.strike),
                'option_expire_date': str(c.expiry),
                'option_type': c.contract_type,
                'side': request.side,
                'quantity': str(request.quantity),
                'market': 'US',
                'instrument_type': 'OPTION',
            }
        ],
    }
    if order_type == 'STOP_LOSS':
        stop = request.stop_price if getattr(request, 'stop_price', None) is not None else request.limit_price
        order['stop_price'] = str(stop)
    else:
        order['limit_price'] = str(request.limit_price)
    return {'account_id': account_id, 'new_orders': [order]}


def build_stop_loss_payload(account_id: str, contract, quantity: int, stop_price: Decimal, client_order_id: str) -> dict:
    """Construct a SELL_TO_CLOSE option STOP_LOSS (market-on-trigger) order."""
    from src.models.schemas import OrderRequest
    request = OrderRequest(
        contract=contract,
        side='SELL',
        quantity=quantity,
        limit_price=stop_price,
        reference_price=stop_price,
        client_order_id=client_order_id,
        order_type='STOP_LOSS',
        stop_price=stop_price,
    )
    return build_place_order_payload(account_id, request)
