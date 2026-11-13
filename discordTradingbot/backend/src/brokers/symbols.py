import re
from datetime import datetime
from decimal import Decimal
from src.models.schemas import Contract


def occ_symbol(contract: Contract, padded=False):
    root = contract.symbol.ljust(6) if padded else contract.symbol
    strike = contract.strike * 1000
    if strike != strike.to_integral_value():
        raise ValueError('OCC strike precision exceeds three decimals')
    return f'{root}{contract.expiry:%y%m%d}{contract.contract_type[0]}{int(strike):08d}'


def parse_occ(value):
    match = re.fullmatch(r'([A-Z]{1,6})\s*(\d{6})([CP])(\d{8})', value)
    if not match:
        raise ValueError('Unsupported option symbol')
    return Contract(symbol=match[1], expiry=datetime.strptime(match[2], '%y%m%d').date(),
        contract_type='CALL' if match[3] == 'C' else 'PUT', strike=Decimal(match[4]) / 1000)
