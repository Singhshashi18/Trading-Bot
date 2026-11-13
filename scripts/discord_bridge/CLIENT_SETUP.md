# Deshann's Discord bridge - quick start

**Use the Chrome/Edge extension on Windows or Mac.** No Python, Tampermonkey,
Discord bot invitation or Discord password is needed. The trading backend must
already be running **on this computer**, and you need its `API_TOKEN` plus the
alert channel link. First installation takes a few steps; reconnecting takes
under a minute. Run in paper mode until capture is checked against the room.

## Browser option (recommended)

1. Extract the client ZIP. Open `chrome://extensions` (Chrome) or
   `edge://extensions` (Edge).
2. Turn **Developer mode ON** -> **Load unpacked** -> select
   `scripts/discord_bridge/chrome_extension` inside the extracted folder.
3. Open Discord in the browser and copy the alert channel's link. Use the
   browser's Extensions menu to open **Deshann Discord Alert Bridge**.
4. Paste that link and your **trading API token**, then click
   **Check backend & start**. Look for **ON / Backend connected**.
5. Refresh the selected Discord tab and leave it open. New text messages with
   author metadata are forwarded. Check **Alert delivered** in the extension
   and the dashboard's alert stream. Loaded history is skipped.

```text
[Discord browser: selected channel]
                 |
       [Extension: ON / delivered]
                 |
 [127.0.0.1:8000 -> trading dashboard]
```

**Stop:** click **Stop capture & clear token**. Reconnect after restarting the
browser; tokens stay in session memory, never in the extension folder or Discord.
Do not run the userscript and extension together. Embeds, attachments, edits,
missing authors and messages older than 30 seconds are skipped. DOM capture is
best effort; enable only where the room permits it. An in-flight request may
finish after Stop; Stop does not pause the trading engine or close positions.

## Desktop alternative (Python 3.10+)

Double-click `scripts/discord_bridge/start_bridge.bat` on Windows or
`start_bridge.command` on Mac. On Linux run `./scripts/discord_bridge/start_bridge.sh`.
First run installs dependencies into a private `.bridge-venv` folder (internet
required; allow extra time). Enter the hidden API token, numeric channel ID and
**exact source-specific notification title** when prompted. Close with Ctrl+C.

- **Windows 10/11:** native WinRT toast capture requires notification-listener
  consent and a host with `userNotificationListener` capability. Plain Python
  may be refused because it lacks packaged app identity. In that case use the
  extension; this launcher does not install a signed MSIX application.
- **Mac:** experimental, **paper-only** Accessibility capture reads only **visible** Notification
  Center cards. Allow Terminal under Privacy & Security -> Accessibility and
  Automation -> System Events when prompted. Clear old Discord notifications
  before starting and keep Notification Center visible. Apple exposes no public
  cross-app notification feed; UI layouts can change. Use the extension for
  live trading instead of relying on this experimental reader.
- **Linux:** requires a graphical session and permission to monitor D-Bus.
  Notifications can be muted/truncated. On every OS, the title must uniquely
  identify the intended channel; its configured channel ID is a label, not OS proof.

**Connection-only test:** `start_bridge.bat --check`,
`./start_bridge.sh --check`, or
`python -m scripts.discord_bridge.desktop_notifications --check` with `API_TOKEN`
in the environment. Success prints **Backend connected** and exits without capture.

**Can't connect?** Start the trading backend; ensure port 8000 is local. A token
error means it differs from the backend's `API_TOKEN`. Never send that token in
Discord or support screenshots. Native OS permission errors cannot be fixed by
changing the backend token. Python and OS consent are first-time prerequisites;
there is no universal, zero-permission desktop installation.
