"""Linux D-Bus desktop notification capture; no Discord credentials required."""
import argparse
import asyncio
import logging

from scripts.discord_bridge.forwarder import Forwarder


def notification_payload(body, channel_id, expected_summary):
    # org.freedesktop.Notifications.Notify: app, replaces, icon, summary, body, ...
    if len(body) < 5 or 'discord' not in str(body[0]).lower():
        return None
    author, text = str(body[3]).strip(), str(body[4]).strip()
    if not text or not expected_summary or author != expected_summary:
        return None
    return dict(channel_id=channel_id, author=author or 'Discord', raw_text=text)


async def listen(channel_id, expected_summary):
    try:
        from dbus_next.aio import MessageBus
        from dbus_next import Message, MessageType
    except ImportError:
        raise SystemExit('Install dbus-next to use Linux desktop capture')
    bus = await MessageBus().connect()
    pending = asyncio.Queue(maxsize=1000)

    def handler(message):
        if message.interface == 'org.freedesktop.Notifications' and message.member == 'Notify':
            payload = notification_payload(message.body, channel_id, expected_summary)
            if payload:
                try:
                    pending.put_nowait(payload)
                except asyncio.QueueFull:
                    logging.error('Notification capture queue full; alert dropped')

    bus.add_message_handler(handler)
    reply = await bus.call(Message(destination='org.freedesktop.DBus',
        path='/org/freedesktop/DBus', interface='org.freedesktop.DBus.Monitoring',
        member='BecomeMonitor', signature='asu',
        body=[["type='method_call',interface='org.freedesktop.Notifications',member='Notify'"], 0]))
    if reply.message_type == MessageType.ERROR:
        bus.disconnect()
        raise SystemExit('Desktop session refused notification monitoring')
    forwarder = Forwarder()
    try:
        while True:
            payload = await pending.get()
            try:
                await asyncio.to_thread(forwarder.send, **payload)
            except Exception:
                logging.error('Notification delivery failed; alert dropped')
    finally:
        bus.disconnect()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--channel-id', required=True)
    parser.add_argument('--summary', required=True, help='Exact source-specific notification title to allow')
    args = parser.parse_args()
    asyncio.run(listen(args.channel_id, args.summary))
