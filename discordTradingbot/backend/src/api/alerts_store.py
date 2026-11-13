"""In-memory alert tracker preserving captured Discord alerts and execution status."""
from dataclasses import asdict, dataclass
from datetime import datetime, timezone


@dataclass
class StoredAlert:
    id: str
    time: str
    timestamp: str
    raw_text: str
    understood_as: str
    note: str
    status: str
    author: str = ''
    channel_id: str = ''

    def to_dict(self) -> dict:
        return asdict(self)


class AlertsStore:
    def __init__(self, maxsize: int = 100):
        self._alerts: list[StoredAlert] = []
        self._maxsize = maxsize

    def record_received(self, alert_id: str, raw_text: str, author: str, channel_id: str, dt: datetime | None = None) -> StoredAlert:
        now = dt or datetime.now(timezone.utc)
        time_str = now.strftime('%H:%M')
        # Check if already present to prevent duplicate records
        for existing in self._alerts:
            if existing.id == alert_id or (existing.raw_text == raw_text and abs((datetime.fromisoformat(existing.timestamp) - now).total_seconds()) < 10):
                return existing

        item = StoredAlert(
            id=alert_id,
            time=f"Today {time_str}",
            timestamp=now.isoformat(),
            raw_text=raw_text,
            understood_as="AI Parsing in progress...",
            note=f"Captured from #{channel_id} by {author}",
            status="Processing",
            author=author,
            channel_id=channel_id,
        )
        self._alerts.insert(0, item)
        if len(self._alerts) > self._maxsize:
            self._alerts.pop()
        return item

    def record_parsed(self, alert_id: str, understood_as: str, note: str = "Verified"):
        for a in self._alerts:
            if a.id == alert_id:
                a.understood_as = understood_as
                a.note = note
                a.status = "Ordered"
                return

    def record_executed(self, alert_id: str, note: str = "Filled at broker"):
        for a in self._alerts:
            if a.id == alert_id:
                a.note = note
                a.status = "Filled"
                return

    def record_rejected(self, alert_id: str, reason: str):
        for a in self._alerts:
            if a.id == alert_id:
                a.note = reason
                a.status = "Rejected" if "No unambiguous" not in reason else "Ignored"
                if "No unambiguous" in reason:
                    a.understood_as = "No trade instruction (Commentary)"
                return

    def get_all(self, limit: int = 50) -> list[dict]:
        return [a.to_dict() for a in self._alerts[:limit]]


global_alerts_store = AlertsStore(maxsize=100)

