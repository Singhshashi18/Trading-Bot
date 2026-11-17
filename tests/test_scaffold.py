from decimal import Decimal
import pytest
from sqlalchemy import inspect
from src.config import Settings
from src.database import Database
from src.models.schemas import TradeSignal, SignalAction, OrderRequest


def test_defaults_and_hard_caps():
    settings = Settings(_env_file=None)
    assert settings.initial_balance == 25000
    assert settings.max_position == 5000
    assert settings.daily_loss_limit == 1000
    assert settings.stop_loss == Decimal('.15')
    with pytest.raises(ValueError):
        Settings(max_position=5001, _env_file=None)
    with pytest.raises(ValueError):
        TradeSignal(action=SignalAction.ENTRY)


@pytest.mark.asyncio
async def test_database_tables(tmp_path):
    db = Database(f'sqlite+aiosqlite:///{tmp_path}/test.db')
    await db.initialize()
    async with db.engine.connect() as conn:
        names = await conn.run_sync(lambda c: inspect(c).get_table_names())
    assert set(names) == {'trades', 'positions', 'processed_messages', 'audit_logs', 'alerts', 'alert_dedup', 'channel_cursors', 'orders', 'schema_revisions'}
    await db.close()
