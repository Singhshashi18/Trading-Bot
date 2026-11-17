from sqlalchemy import event, inspect, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from src.models.db_models import Base, SchemaRevision


class Database:
    def __init__(self, url: str):
        self.engine = create_async_engine(url, pool_pre_ping=True)
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False)
        if self.engine.dialect.name == 'sqlite':
            @event.listens_for(self.engine.sync_engine, 'connect')
            def pragmas(connection, record):
                cursor = connection.cursor()
                cursor.execute('PRAGMA foreign_keys=ON')
                cursor.execute('PRAGMA busy_timeout=5000')
                cursor.close()

    async def initialize(self):
        # Additive revision: existing tables/records are never dropped or reset.
        async with self.engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
            columns = await connection.run_sync(lambda conn: {c['name'] for c in inspect(conn).get_columns('orders')})
            if 'source_alert_id' not in columns:
                await connection.execute(text('ALTER TABLE orders ADD COLUMN source_alert_id VARCHAR(64)'))
            await connection.execute(text('CREATE INDEX IF NOT EXISTS ix_orders_source_alert_id ON orders (source_alert_id)'))
        async with self.sessions.begin() as session:
            if await session.get(SchemaRevision, '014-durable-history') is None:
                session.add(SchemaRevision(revision='014-durable-history'))

    async def close(self):
        await self.engine.dispose()
