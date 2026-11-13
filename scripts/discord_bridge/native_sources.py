"""Opt-in OS capture. Platform dependencies are imported only when selected."""
import asyncio
import hashlib
import json
from dataclasses import dataclass, replace
from datetime import datetime, timezone
from pathlib import Path


@dataclass(frozen=True)
class DesktopNotice:
    id: str
    app: str
    title: str
    text: str
    timestamp: datetime


class WindowsSource:
    def __init__(self):
        self.listener = None
        self.access_status = None
        self.kinds = None

    async def read(self):
        if self.listener is None:
            try:
                # PyWinRT split packages, not the obsolete monolithic winrt wheel.
                import winrt.windows.foundation.collections
                from winrt.windows.ui.notifications.management import UserNotificationListener, UserNotificationListenerAccessStatus
                from winrt.windows.ui.notifications import NotificationKinds
                self.listener = UserNotificationListener.current
                self.access_status = UserNotificationListenerAccessStatus
                self.kinds = NotificationKinds
            except ImportError:
                raise RuntimeError('Windows listener dependencies missing. Use start_bridge.bat to install them.') from None
        try:
            access = self.listener.get_access_status()
            # Consent must be granted by the OS user. A packaged app identity with
            # userNotificationListener capability may be needed; never bypass it.
            if access != self.access_status.ALLOWED:
                access = await self.listener.request_access_async()
            if access != self.access_status.ALLOWED:
                raise RuntimeError('Windows notification access denied. Enable it in Settings or use the browser extension.')
            items = await self.listener.get_notifications_async(self.kinds.TOAST)
        except RuntimeError:
            raise
        except Exception:
            raise RuntimeError('Windows requires notification consent and an app identity with userNotificationListener capability. Use the browser extension if this Python host cannot request access.') from None
        result = []
        for item in items:
            try:
                app = item.app_info.display_info.display_name
                if app.strip().casefold() not in ('discord', 'discord canary', 'discord ptb'):
                    continue
                binding = item.notification.visual.get_binding('ToastGeneric')
                if binding is None:
                    continue
                texts = [str(t.text).strip() for t in binding.get_text_elements() if str(t.text).strip()]
                if len(texts) < 2:
                    continue
                created = item.creation_time
                if not isinstance(created, datetime) or created.utcoffset() is None:
                    continue
                result.append(DesktopNotice(str(item.id) + ':' + created.isoformat(), app, texts[0], '\n'.join(texts[1:]), created))
            except Exception:
                continue  # One malformed toast must not suppress other messages.
        return result


def mac_notices(tree, observed_at=None):
    """Extract only identifiable Discord cards, never a whole mixed-app window."""
    observed_at = observed_at or datetime.now(timezone.utc)
    result = []
    def visit(node):
        if not isinstance(node, dict):
            return
        identifier = str(node.get('identifier', ''))
        if node.get('subrole') == 'AXNotificationCenterAlert' or identifier.startswith('notification-'):
            texts = []
            def collect(child):
                if child.get('role') == 'AXStaticText' and child.get('value'):
                    texts.append(str(child['value']).strip())
                for nested in child.get('children', []):
                    collect(nested)
            collect(node)
            # macOS accessibility layouts vary. Require an explicit app label;
            # do not guess the originating application from a message mention.
            app = str(node.get('app', ''))
            if not app and texts and texts[0].casefold() in ('discord', 'discord canary', 'discord ptb'):
                app = texts.pop(0)
            if app.casefold() in ('discord', 'discord canary', 'discord ptb') and len(texts) >= 2:
                key = hashlib.sha256(json.dumps([identifier, app, texts], ensure_ascii=False).encode()).hexdigest()
                result.append(DesktopNotice(key, app, texts[0], '\n'.join(texts[1:]), observed_at))
            return
        for child in node.get('children', []):
            visit(child)
    visit(tree)
    return result


class MacSource:
    """Reads visible Notification Center UI with user-granted Accessibility."""
    def __init__(self):
        self._instances = {}
        self._sequence = 0

    def identify_cards(self, notices):
        active = {}
        result = []
        for item in notices:
            if item.id in self._instances:
                identity = self._instances[item.id]
            else:
                self._sequence += 1
                identity = f'{item.id}:{self._sequence}'
            active[item.id] = identity
            result.append(replace(item, id=identity))
        self._instances = active
        return result

    async def read(self):
        process = await asyncio.create_subprocess_exec('/usr/bin/osascript', '-l', 'JavaScript',
            str(Path(__file__).with_name('mac_notification_snapshot.js')),
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
        try:
            stdout, _ = await asyncio.wait_for(process.communicate(), timeout=10)
        except asyncio.TimeoutError:
            process.kill()
            await process.wait()
            raise RuntimeError('Notification Center read timed out. Check Accessibility permission.') from None
        except asyncio.CancelledError:
            if process.returncode is None:
                process.kill()
            await process.wait()
            raise
        if process.returncode:
            raise RuntimeError('Allow Terminal Accessibility and System Events Automation in macOS Privacy & Security, and open Notification Center. Browser extension is recommended.')
        try:
            tree = json.loads(stdout)
        except (ValueError, UnicodeDecodeError):
            raise RuntimeError('Notification Center returned an unsupported accessibility layout; use the browser extension.') from None
        if not tree.get('visible'):
            self._instances.clear()
            return None  # Clear capture baseline when Notification Center closes.
        return self.identify_cards(mac_notices(tree))


class DesktopProcessor:
    def __init__(self, channel_id, summary, forwarder, clock=None):
        self.channel_id, self.summary, self.forwarder = channel_id, summary, forwarder
        self.clock = clock or (lambda: datetime.now(timezone.utc))
        self.baseline = False
        self.seen = set()

    async def process(self, notices):
        if notices is None:
            self.baseline = False
            return 0
        ids = {item.id for item in notices}
        if not self.baseline:
            self.seen.update(ids)
            self.baseline = True
            return 0
        delivered = 0
        for item in sorted(notices, key=lambda notice: notice.timestamp):
            if item.id in self.seen:
                continue
            self.seen.add(item.id)
            if item.app.strip().casefold() not in ('discord', 'discord canary', 'discord ptb') or item.title != self.summary or not item.text.strip():
                continue
            age = (self.clock() - item.timestamp).total_seconds()
            if age < -5 or age > 30:
                continue
            try:
                sent = await asyncio.to_thread(self.forwarder.send, self.channel_id, item.title, item.text, item.timestamp.isoformat())
                delivered += int(sent)
            except Exception:
                print('Notification delivery failed; alert dropped. Check backend health.')
        if len(self.seen) > 10000:
            self.seen.intersection_update(ids)
        return delivered
