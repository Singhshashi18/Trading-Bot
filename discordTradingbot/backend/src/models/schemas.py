from datetime import date, datetime, timezone
from decimal import Decimal
from enum import StrEnum
from uuid import uuid4
from pydantic import BaseModel, ConfigDict, Field, model_validator


class SignalAction(StrEnum):
    ENTRY = 'ENTRY'
    TRIM = 'TRIM'
    RELOAD = 'RELOAD'
    MOVE_STOP_BREAKEVEN = 'MOVE_STOP_BREAKEVEN'
    ALL_OUT = 'ALL_OUT'


class ContractType(StrEnum):
    CALL = 'CALL'
    PUT = 'PUT'


class Contract(BaseModel):
    model_config = ConfigDict(extra='forbid')
    symbol: str = Field(pattern=r'^[A-Z]{1,6}$')
    strike: Decimal = Field(gt=0)
    expiry: date
    contract_type: ContractType

    @property
    def key(self) -> str:
        return f'{self.symbol}:{self.expiry}:{self.strike.normalize()}:{self.contract_type}'


class TradeSignal(BaseModel):
    model_config = ConfigDict(extra='forbid')
    action: SignalAction
    contract: Contract | None = None
    symbol: str | None = None
    limit_price: Decimal | None = Field(default=None, gt=0)
    raw_text: str = ''
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @model_validator(mode='after')
    def validate_entry(self):
        if self.action in (SignalAction.ENTRY, SignalAction.RELOAD):
            if self.contract is None or self.limit_price is None:
                raise ValueError('Entry requires contract and limit price')
        return self


class OptionQuote(BaseModel):
    contract: Contract
    bid: Decimal = Field(ge=0)
    ask: Decimal = Field(gt=0)
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @model_validator(mode='after')
    def valid_market(self):
        if self.ask < self.bid or self.timestamp.utcoffset() is None:
            raise ValueError('Crossed market or timezone missing')
        return self


class OrderRequest(BaseModel):
    contract: Contract
    side: str = Field(pattern=r'^(BUY|SELL)$')
    quantity: int = Field(gt=0, strict=True)
    limit_price: Decimal = Field(gt=0)
    reference_price: Decimal = Field(gt=0)
    client_order_id: str = Field(default_factory=lambda: str(uuid4()))
    order_type: str = Field(default='LIMIT', pattern=r'^(LIMIT|STOP_LOSS)$')
    stop_price: Decimal | None = None


class Order(BaseModel):
    id: str
    request: OrderRequest
    status: str = Field(pattern=r'^(PENDING|FILLED|CANCELLED|REJECTED|PARTIAL)$')
    filled_quantity: int = Field(default=0, ge=0)
    fill_price: Decimal | None = None
    fee: Decimal = Decimal('0')


class Position(BaseModel):
    contract: Contract
    quantity: int = Field(gt=0)
    average_price: Decimal = Field(gt=0)
    mark: Decimal = Field(ge=0)
    stop_price: Decimal = Field(ge=0)
    stage: int = Field(default=0, ge=0, le=2)
    broker_stop_order_id: str | None = None

    @property
    def unrealized_pnl(self) -> Decimal:
        return (self.mark - self.average_price) * self.quantity * 100
