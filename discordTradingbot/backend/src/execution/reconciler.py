import asyncio
from src.models.db_models import PositionRow
from src.risk.risk_manager import BotState


class Reconciler:
    def __init__(self, manager, interval=15):
        if not 15 <= interval <= 30:
            raise ValueError('Reconciliation interval must be 15–30 seconds')
        self.manager, self.interval = manager, interval

    async def once(self):
        manager = self.manager
        async with manager._lock:
            await manager.sync_pending()
            actual = {p.contract.key: p for p in await manager.broker.get_positions()}
            # A broker can fill between the status query and holdings snapshot.
            # Never adopt quantities for contracts with unresolved orders.
            waiting = {o.request.contract.key for o in manager.pending.values()}
            for key in waiting:
                if key in manager.positions:
                    actual[key] = manager.positions[key].model_copy(deep=True)
                else:
                    actual.pop(key, None)
            drift = set(actual) != set(manager.positions) or any(
                actual[key].quantity != manager.positions[key].quantity or actual[key].average_price != manager.positions[key].average_price
                for key in set(actual) & set(manager.positions))
            if drift:
                for key, position in actual.items():
                    if key in manager.positions:
                        position.stop_price = manager.positions[key].stop_price
                        position.stage = manager.positions[key].stage
                        position.broker_stop_order_id = getattr(manager.positions[key], 'broker_stop_order_id', None)
                manager.positions = actual
                async with manager.db.sessions.begin() as session:
                    await manager.save_positions(session)
                await manager.audit('RECONCILIATION_DRIFT', 'Broker holdings adopted')
                # Re-arm protection for any adopted long that lost its native stop link.
                for position in list(manager.positions.values()):
                    if not getattr(position, 'broker_stop_order_id', None):
                        await manager.ensure_native_stop(position, replace=False)
            if manager.risk.state == BotState.RECONCILIATION_REQUIRED:
                manager.risk.state = BotState.PAUSED if manager.risk.manual_pause else BotState.RUNNING
                await manager.audit('RECONCILED', f'Holdings matched broker; state restored to {manager.risk.state}')
            return drift

    async def run(self):
        while True:
            try:
                await self.once()
            except Exception:
                self.manager.risk.state = BotState.RECONCILIATION_REQUIRED
                await self.manager.audit('RECONCILIATION_FAILED', 'Broker or database unavailable; entries blocked')
            await asyncio.sleep(self.interval)
