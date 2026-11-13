from fastapi.testclient import TestClient
from src.api.ingest import create_app

PAYLOAD = dict(source='discord', channel_id='123', author='analyst', raw_text='BUY SPY', timestamp='2026-11-03T12:00:00Z')


def test_accepts_alert_and_rejects_duplicate():
    app = create_app()
    with TestClient(app) as client:
        assert client.post('/api/ingest/alert', json=PAYLOAD).status_code == 202
        assert client.post('/api/ingest/alert', json=PAYLOAD).status_code == 409
        assert app.state.ingestion.get_nowait().raw_text == 'BUY SPY'


def test_validation():
    with TestClient(create_app()) as client:
        for change in ({'raw_text': ''}, {'timestamp': 'yesterday'}, {'source': 'other'}, {'timestamp': '2026-11-03T12:00:00'}):
            assert client.post('/api/ingest/alert', json=PAYLOAD | change).status_code == 422


def test_fifo_and_full_queue_does_not_poison_retry():
    from src.api.ingest import IngestionQueue
    queue = IngestionQueue(capacity=1)
    with TestClient(create_app(queue)) as client:
        assert client.post('/api/ingest/alert', json=PAYLOAD).status_code == 202
        second = PAYLOAD | {'raw_text': 'TRIM SPY'}
        assert client.post('/api/ingest/alert', json=second).status_code == 503
        assert queue.get_nowait().raw_text == 'BUY SPY'
        assert client.post('/api/ingest/alert', json=second).status_code == 202
        assert queue.get_nowait().raw_text == 'TRIM SPY'


def test_dedup_expiry_and_timestamp_independence():
    from src.api.ingest import IngestionQueue
    now = [0]
    with TestClient(create_app(IngestionQueue(clock=lambda: now[0]))) as client:
        assert client.post('/api/ingest/alert', json=PAYLOAD).status_code == 202
        now[0] = 299
        changed_time = PAYLOAD | {'timestamp': '2026-11-03T12:01:00Z'}
        assert client.post('/api/ingest/alert', json=changed_time).status_code == 409
        now[0] = 300
        assert client.post('/api/ingest/alert', json=changed_time).status_code == 202


def test_forwarder_delivers_through_real_api():
    from scripts.discord_bridge.forwarder import Forwarder
    app = create_app()
    with TestClient(app) as client:
        sender = Forwarder(client=client)
        assert sender.send('123', 'analyst', 'BUY SPY', PAYLOAD['timestamp'])
        assert not sender.send('123', 'analyst', 'BUY SPY', PAYLOAD['timestamp'])
        assert app.state.ingestion.get_nowait().channel_id == '123'


def test_forwarder_rejects_remote_endpoints():
    import pytest
    from scripts.discord_bridge.forwarder import Forwarder
    with pytest.raises(ValueError):
        Forwarder('https://example.com/api/ingest/alert')


def test_notification_filter_and_delivery():
    from scripts.discord_bridge.desktop_notifications import notification_payload
    from scripts.discord_bridge.forwarder import Forwarder
    assert notification_payload(['Mail', 0, '', 'sender', 'message'], '123', 'analyst') is None
    assert notification_payload(['Discord', 0, '', 'analyst', ''], '123', 'analyst') is None
    payload = notification_payload(['Discord', 0, '', 'analyst', 'BUY SPY'], '123', 'analyst')
    assert notification_payload(['Discord', 0, '', 'other room', 'BUY SPY'], '123', 'analyst') is None
    app = create_app()
    with TestClient(app) as client:
        assert Forwarder(client=client).send(**payload)
        assert app.state.ingestion.get_nowait().raw_text == 'BUY SPY'


def test_webhook_events_mentions_and_redacted_failure():
    import httpx
    import pytest
    from src.notifications.discord_notifier import DiscordNotifier
    captured = []
    def handler(request):
        import json
        captured.append(json.loads(request.content))
        return httpx.Response(204)
    url = 'https://discord.com/api/webhooks/test/fake'
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        notifier = DiscordNotifier(url, client)
        for event in ['filled', 'trim', 'stop_loss', 'circuit_breaker']:
            notifier.notify(event, '@everyone event')
        assert len(captured) == 4
        assert captured[0]['embeds'][0]['title'] == 'Order filled'
        assert all(item['allowed_mentions'] == {'parse': []} for item in captured)
    with httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(429))) as client:
        with pytest.raises(RuntimeError, match='^Discord notification delivery failed$'):
            DiscordNotifier(url, client).notify('filled', 'test')
