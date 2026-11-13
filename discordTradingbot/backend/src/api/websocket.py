import asyncio
from datetime import datetime, timezone


class EventBus:
    def __init__(self):
        self.subscribers = set()
        self.history = []

    async def publish(self, event, payload):
        item = {'event': event, 'payload': payload, 'timestamp': datetime.now(timezone.utc).isoformat()}
        self.history = (self.history + [item])[-200:]
        for queue in tuple(self.subscribers):
            if queue.full():
                queue.get_nowait()
            queue.put_nowait(item)

    def subscribe(self):
        queue = asyncio.Queue(maxsize=200)
        self.subscribers.add(queue)
        return queue

    def unsubscribe(self, queue):
        self.subscribers.discard(queue)
