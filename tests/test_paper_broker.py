from datetime import datetime, timedelta, timezone
from decimal import Decimal
import pytest
from src.brokers.paper import PaperBroker
from src.models.schemas import Contract, OptionQuote, OrderRequest


def contract():
    return Contract(symbol='SPY', strike=600, expiry=datetime.now(timezone.utc).date() + timedelta(days=10), contract_type='CALL')


@pytest.mark.asyncio
async def test_buy_trim_exit_accounting():
    broker = PaperBroker()
    c = contract()
    await broker.update_quote(OptionQuote(contract=c, bid='1.95', ask='2'))
    order = await broker.place_limit_order(OrderRequest(contract=c, side='BUY', quantity=10, limit_price=2, reference_price=2))
    assert order.status == 'FILLED'
    assert await broker.get_balance() == Decimal('22999.70')
    await broker.update_quote(OptionQuote(contract=c, bid='2.20', ask='2.25'))
    assert (await broker.get_positions())[0].unrealized_pnl == 200
    assert (await broker.close_position(c, 5)).filled_quantity == 5
    assert (await broker.get_positions())[0].quantity == 5
    await broker.close_position(c)
    assert await broker.get_positions() == []
    assert broker.realized_pnl == Decimal('199.40')


@pytest.mark.asyncio
async def test_pending_cancel_and_idempotence():
    b = PaperBroker()
    c = contract()
    await b.update_quote(OptionQuote(contract=c, bid=2, ask='2.1'))
    request = OrderRequest(contract=c, side='BUY', quantity=1, limit_price=2, reference_price=2)
    order = await b.place_limit_order(request)
    assert order.status == 'PENDING'
    assert (await b.place_limit_order(request)).id == order.id
    assert (await b.cancel_order(order.id)).status == 'CANCELLED'
    await b.update_quote(OptionQuote(contract=c, bid='1.9', ask=2))
    assert await b.get_positions() == []


@pytest.mark.asyncio
async def test_cancel_missing_order_is_value_error():
    b = PaperBroker()
    with pytest.raises(ValueError, match='Order not found'):
        await b.cancel_order('ghost-order')


@pytest.mark.asyncio
async def test_native_stop_triggers_on_quote():
    b = PaperBroker()
    c = contract()
    await b.update_quote(OptionQuote(contract=c, bid='1.95', ask=2))
    await b.place_limit_order(OrderRequest(contract=c, side='BUY', quantity=2, limit_price=2, reference_price=2))
    stop = await b.place_stop_order(c, 2, Decimal('1.70'), 'stop1')
    assert stop.status == 'PENDING'
    await b.update_quote(OptionQuote(contract=c, bid='1.70', ask='1.75'))
    assert (await b.get_order('stop1')).status == 'FILLED'
    assert await b.get_positions() == []


@pytest.mark.asyncio
async def test_slippage_and_insufficient_cash():
    b = PaperBroker(balance=100)
    c = contract()
    await b.update_quote(OptionQuote(contract=c, bid='2.2', ask='2.3'))
    assert (await b.place_limit_order(OrderRequest(contract=c, side='BUY', quantity=1, limit_price=3, reference_price=2))).status == 'REJECTED'
    assert (await b.place_limit_order(OrderRequest(contract=c, side='BUY', quantity=1, limit_price=3, reference_price=3))).status == 'REJECTED'


@pytest.mark.asyncio
async def test_pending_fills_on_new_quote():
    b = PaperBroker()
    c = contract()
    await b.update_quote(OptionQuote(contract=c, bid=2, ask='2.1'))
    order = await b.place_limit_order(OrderRequest(contract=c, side='BUY', quantity=1, limit_price=2, reference_price=2))
    await b.update_quote(OptionQuote(contract=c, bid='1.95', ask=2))
    assert (await b.get_order(order.id)).status == 'FILLED'
