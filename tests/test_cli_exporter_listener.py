import asyncio
import json
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from src.listeners.cli_exporter_listener import CLIExporterListener
from src.api.ingest import Alert


class DummyIngestion:
    def __init__(self):
        self.alerts = []

    def submit(self, alert: Alert):
        self.alerts.append(alert)


@pytest.mark.asyncio
async def test_cli_listener_sync_watermark():
    mock_msgs = [
        {'id': '100', 'content': 'old msg 1', 'timestamp': '2026-11-03T10:00:00+00:00'},
        {'id': '250', 'content': 'old msg 2', 'timestamp': '2026-11-03T10:01:00+00:00'},
        {'id': '150', 'content': 'old msg 3', 'timestamp': '2026-11-03T10:00:30+00:00'},
    ]
    listener = CLIExporterListener('dummy_token', '12345', DummyIngestion())
    with patch.object(listener, '_execute_export', new_callable=AsyncMock) as mock_exec:
        mock_exec.return_value = mock_msgs
        await listener._sync_watermark()
        assert listener.last_message_id == '250'
        mock_exec.assert_awaited_once_with(after_id=None, limit_flag=True)


@pytest.mark.asyncio
async def test_cli_listener_poll_once_submits_alerts():
    ingestion = DummyIngestion()
    listener = CLIExporterListener('dummy_token', '99999', ingestion)
    listener.last_message_id = '200'

    incoming_msgs = [
        {
            'id': '201',
            'content': 'BTO SPY 600C 11/06 @ 2.10',
            'timestamp': '2026-11-03T10:05:00+00:00',
            'author': {'name': 'TraderA', 'isBot': False},
        },
        {
            'id': '202',
            'content': 'Bot automated status',
            'timestamp': '2026-11-03T10:05:10+00:00',
            'author': {'name': 'BotUser', 'isBot': True},
        },
        {
            'id': '203',
            'content': 'STC SPY 600C @ 2.80',
            'timestamp': '2026-11-03T10:06:00+00:00',
            'author': {'name': 'TraderA', 'nickname': 'TopAnalyst', 'isBot': False},
        },
    ]

    with patch.object(listener, '_execute_export', new_callable=AsyncMock) as mock_exec:
        mock_exec.return_value = incoming_msgs
        await listener._poll_once()

        assert len(ingestion.alerts) == 2
        assert ingestion.alerts[0].raw_text == 'BTO SPY 600C 11/06 @ 2.10'
        assert ingestion.alerts[0].author == 'TraderA'
        assert ingestion.alerts[0].source == 'discord'

        assert ingestion.alerts[1].raw_text == 'STC SPY 600C @ 2.80'
        assert ingestion.alerts[1].author == 'TopAnalyst'
        assert ingestion.alerts[1].source == 'discord'

        assert listener.last_message_id == '203'


@pytest.mark.asyncio
async def test_cli_listener_execute_export_missing_binary():
    listener = CLIExporterListener('dummy_token', '12345', DummyIngestion(), cli_path='/nonexistent/cli')
    res = await listener._execute_export()
    assert res == []


@pytest.mark.asyncio
async def test_cli_listener_command_construction():
    listener = CLIExporterListener('dummy_token', '12345', DummyIngestion(), cli_path='/bin/echo')
    
    with patch('os.path.exists', return_value=True), \
         patch('asyncio.create_subprocess_exec') as mock_subproc, \
         patch('tempfile.NamedTemporaryFile') as mock_tmp, \
         patch('builtins.open') as mock_open:

        mock_proc = AsyncMock()
        mock_proc.wait = AsyncMock(return_value=0)
        mock_subproc.return_value = mock_proc

        mock_tmp_instance = MagicMock()
        mock_tmp_instance.name = '/tmp/fake_export.json'
        mock_tmp.return_value.__enter__.return_value = mock_tmp_instance

        with patch('os.path.getsize', return_value=50), \
             patch('json.load', return_value={'messages': [{'id': '10'}]}), \
             patch('os.remove'):
            res = await listener._execute_export(after_id='999')

        assert res == [{'id': '10'}]
        # Check command invocation args
        args = mock_subproc.call_args[0]
        assert args[0] == '/bin/echo'
        assert args[1:3] == ('export', '-c')
        assert '12345' in args
        assert '--after' in args
        assert '999' in args
