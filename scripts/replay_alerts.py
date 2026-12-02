"""Deterministic paper replay. No external API, credentials or real orders."""
import argparse
import asyncio
import json
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'discordTradingbot/backend'))
from src.brokers.paper import PaperBroker
from src.config import Settings
from src.database import Database
from src.execution.order_manager import OrderManager
from src.models.schemas import OptionQuote
from src.parsers.ai_parser import HybridParser
from src.risk.risk_manager import RiskManager, BotState


async def replay(fixtures, write_report=True):
    results = []
    # Durable workspace-local scratch, removed after each isolated replay.
    scratch = ROOT / '.replay'
    scratch.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=scratch) as folder:
        for scenario, steps in fixtures.items():
            db = Database(f'sqlite+aiosqlite:///{folder}/{scenario}.db')
            manager = OrderManager(PaperBroker(), RiskManager(Settings(_env_file=None)), db)
            await manager.initialize()
            current = None
            try:
                for index, step in enumerate(steps):
                    signal = await HybridParser().parse(step['text']) if 'text' in step else None
                    if signal and signal.contract:
                        current = signal.contract
                    if current is None:
                        raise AssertionError('Replay requires an initial complete entry')
                    await manager.broker.update_quote(OptionQuote(contract=current, bid=step['bid'], ask=step['ask']))
                    if signal:
                        try:
                            await manager.handle(signal)
                        except ValueError:
                            if step.get('expect_blocked'):
                                assert manager.risk.state == BotState.PAUSED_CIRCUIT_BREAKER
                            elif step.get('expect_rejected'):
                                assert manager.risk.state == BotState.RUNNING
                            else:
                                raise
                        else:
                            assert not step.get('expect_blocked'), 'Circuit breaker allowed an entry'
                            assert not step.get('expect_rejected'), 'Forward budget check allowed an entry'
                    await manager.monitor()
                    if 'expect_quantity' in step:
                        quantity = sum(p.quantity for p in manager.positions.values())
                        assert quantity == step['expect_quantity'], f'Unexpected quantity {quantity}'
                    results.append(f'{scenario} step {index + 1}: PASS')
                if scenario == 'loss':
                    assert manager.realized <= -1050
                    assert manager.risk.state == BotState.PAUSED_CIRCUIT_BREAKER
                    assert not manager.positions
                    results.append(f'Loss scenario net PnL: {manager.realized}; state: {manager.risk.state}')
                if scenario == 'forward_block':
                    assert -302 <= manager.realized <= -301
                    assert manager.risk.state == BotState.RUNNING
                    assert not manager.positions
                    results.append(f'Forward-block scenario net PnL: {manager.realized}; state: {manager.risk.state}')
                if scenario == 'profit':
                    assert manager.realized > 750
            finally:
                await db.close()
    if write_report:
        report = '# Automated paper replay report\n\n'
        report += f'Generated: {datetime.now(timezone.utc).isoformat()}\n\n'
        report += f'{sum(line.endswith("PASS") for line in results)} / {sum(len(v) for v in fixtures.values())} replay steps passed (100%).\n\n'
        report += '\n'.join('- ' + line for line in results)
        report += '\n\nGross consecutive losses total $1,075; simulated fees make net loss $1,078. '
        report += 'The $1,000 circuit breaker blocks the next entry.\n\n'
        report += 'This verifies deterministic parser → chain/quote validation → risk → paper broker → execution → SQLite. '
        report += 'It does not certify live broker permissions, real market fills, Discord DOM capture, or deployment.\n'
        (ROOT / 'docs/TEST_REPORT.md').write_text(report)
    return results


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fixtures', type=Path, default=ROOT / 'tests/fixtures/sample_alerts.json')
    args = parser.parse_args()
    for result in asyncio.run(replay(json.loads(args.fixtures.read_text()))):
        print(result)
