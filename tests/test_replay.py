import json
from pathlib import Path
import pytest
from scripts.replay_alerts import replay


@pytest.mark.asyncio
async def test_full_paper_replay():
    fixtures = json.loads((Path(__file__).parent / 'fixtures/sample_alerts.json').read_text())
    results = await replay(fixtures, write_report=False)
    assert sum(line.endswith('PASS') for line in results) == 11
