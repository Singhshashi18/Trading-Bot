"""Local Discord notification capture for Windows, macOS and Linux."""
import argparse
import asyncio
import logging
import getpass
import os
import sys
from pathlib import Path

if __package__ in (None, ''):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from scripts.discord_bridge.forwarder import Forwarder


def notification_payload(body, channel_id, expected_summary):
    # org.freedesktop.Notifications.Notify: app, replaces, icon, summary, body, ...
    if len(body) < 5 or 'discord' not in str(body[0]).lower():
        return None
    author, text = str(body[3]).strip(), str(body[4]).strip()
    if not text or not expected_summary or author != expected_summary:
        return None
    return dict(channel_id=channel_id, author=author or 'Discord', raw_text=text)


async def listen_linux(channel_id, expected_summary, forwarder):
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
    try:
        while True:
            payload = await pending.get()
            try:
                await asyncio.to_thread(forwarder.send, **payload)
            except Exception:
                logging.error('Notification delivery failed; alert dropped')
    finally:
        bus.disconnect()


async def listen(channel_id, expected_summary, forwarder=None, platform=None):
    from scripts.discord_bridge.native_sources import WindowsSource, MacSource, DesktopProcessor
    forwarder = forwarder or Forwarder()
    platform = platform or sys.platform
    if platform.startswith('linux'):
        await listen_linux(channel_id, expected_summary, forwarder)
        return
    if platform == 'win32':
        source = WindowsSource()
    elif platform == 'darwin':
        source = MacSource()
        print('macOS: clear old Discord notifications, keep Notification Center visible. Accessibility capture is best effort; browser extension is recommended.')
    else:
        raise RuntimeError('Unsupported OS. Use Chrome or Edge extension.')
    processor = DesktopProcessor(channel_id, expected_summary, forwarder)
    while True:
        await processor.process(await source.read())
        await asyncio.sleep(1)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--channel-id', default=os.environ.get('BRIDGE_CHANNEL_ID'))
    parser.add_argument('--summary', default=os.environ.get('BRIDGE_SUMMARY'), help='Exact source-specific notification title to allow')
    parser.add_argument('--check', action='store_true', help='Check authenticated backend status and exit; sends no alerts')
    parser.add_argument('--interactive', action='store_true', help='Prompt for channel/title and token without saving credentials')
    args = parser.parse_args(argv)
    token = os.environ.get('API_TOKEN', '')
    if args.interactive:
        if not token:
            token = getpass.getpass('Trading API token (hidden): ')
        if not args.check:
            args.channel_id = args.channel_id or input('Source Discord channel ID: ').strip()
            args.summary = args.summary or input('Exact source-specific notification title: ').strip()
    if not token:
        print('API_TOKEN is missing. Use the 1-click launcher or set it in the environment.', file=sys.stderr)
        return 1
    forwarder = Forwarder(api_token=token)
    try:
        status = forwarder.check()
        print(f"Backend connected: {status['state']}")
        if args.check:
            return 0
        if sys.platform == 'darwin' and status.get('paper') is not True:
            raise ValueError('Experimental macOS notification capture is paper-only because card arrival times cannot be verified. Use the browser extension for live capture.')
        if not args.channel_id or not args.summary:
            parser.error('Listening requires --channel-id and --summary (or --interactive)')
        if not args.channel_id.isdigit():
            parser.error('channel-id must contain only digits')
        asyncio.run(listen(args.channel_id, args.summary, forwarder))
    except (ValueError, RuntimeError) as error:
        print(str(error), file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print('Bridge stopped.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
