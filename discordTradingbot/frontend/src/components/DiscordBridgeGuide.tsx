'use client';
import { useState } from 'react';
import { RadioIcon, CheckCircleIcon, TerminalIcon, KeyIcon } from './Icons';

export default function DiscordBridgeGuide({ token }: { token: string }) {
  const [copied, setCopied] = useState<string | null>(null);

  const copy = (text: string, id: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2500);
  };

  const curlExample = `curl -X POST http://127.0.0.1:8000/api/ingest/alert \\
  -H "Authorization: Bearer ${token || '<YOUR_TOKEN>'}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "source": "discord",
    "channel_id": "vip-alerts",
    "author": "AlertsTrader",
    "raw_text": "BTO SPY 510C 05/17 @ 1.80",
    "timestamp": "'$(date -u +"%Y-%m-%dT%H:%M:%SZ")'"
  }'`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div className="panel">
        <div className="panel-heading">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <RadioIcon className="w-4 h-4 cyan" />
            <h2>Discord Alert Scraper Bridge Integration</h2>
          </div>
          <span className="badge positive">DECOUPLED ARCHITECTURE</span>
        </div>
        <div style={{ padding: '24px' }}>
          <p className="muted" style={{ fontSize: '14px', lineHeight: '1.6', marginBottom: '20px' }}>
            Because you are a member/subscriber in the private Discord server (not a server administrator), the bot cannot use a server-level bot token. Instead, signals are scraped safely from your client device and forwarded to the local ingestion API:
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px', marginBottom: '28px' }}>
            <div style={{ background: 'var(--surface-card)', border: '1px solid var(--line)', borderRadius: '10px', padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                <span className="brand-mark" style={{ width: '32px', height: '32px', fontSize: '16px' }}>1</span>
                <strong style={{ fontSize: '15px' }}>Chrome / Edge Extension</strong>
              </div>
              <p className="muted" style={{ fontSize: '12px', lineHeight: '1.5', marginBottom: '14px' }}>
                Recommended primary method. Seamlessly captures messages from Discord Web in Chrome/Edge and forwards them instantly via the local loopback.
              </p>
              <ol style={{ paddingLeft: '18px', fontSize: '12px', color: 'var(--text)', lineHeight: '1.8' }}>
                <li>Open <code>chrome://extensions</code> in your browser</li>
                <li>Enable <b>Developer mode</b> (toggle in top right)</li>
                <li>Click <b>Load unpacked</b></li>
                <li>Select folder: <code>scripts/discord_bridge/chrome_extension/</code></li>
                <li>Click extension icon, enter token, click Save</li>
              </ol>
            </div>

            <div style={{ background: 'var(--surface-card)', border: '1px solid var(--line)', borderRadius: '10px', padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                <span className="brand-mark" style={{ width: '32px', height: '32px', fontSize: '16px' }}>2</span>
                <strong style={{ fontSize: '15px' }}>Desktop Notification Listeners</strong>
              </div>
              <p className="muted" style={{ fontSize: '12px', lineHeight: '1.5', marginBottom: '14px' }}>
                Cross-platform native launchers that monitor Discord desktop app popups and toast notifications without touching Discord internals.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ background: 'var(--base)', padding: '8px 12px', borderRadius: '6px', fontSize: '11px', fontFamily: 'monospace' }}>
                  <b className="cyan">Windows 1-Click:</b> <code>scripts/discord_bridge/start_bridge.bat</code>
                </div>
                <div style={{ background: 'var(--base)', padding: '8px 12px', borderRadius: '6px', fontSize: '11px', fontFamily: 'monospace' }}>
                  <b className="cyan">macOS Launcher:</b> <code>scripts/discord_bridge/start_bridge.command</code>
                </div>
                <div style={{ background: 'var(--base)', padding: '8px 12px', borderRadius: '6px', fontSize: '11px', fontFamily: 'monospace' }}>
                  <b className="cyan">Linux Shell:</b> <code>scripts/discord_bridge/start_bridge.sh</code>
                </div>
              </div>
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--line)', paddingTop: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <TerminalIcon className="w-4 h-4 cyan" />
                <strong style={{ fontSize: '14px' }}>Direct Ingestion API Format</strong>
              </div>
              <button
                type="button"
                onClick={() => copy(curlExample, 'curl')}
                style={{ fontSize: '11px', padding: '4px 10px', minHeight: '28px' }}
              >
                {copied === 'curl' ? (
                  <>
                    <CheckCircleIcon className="w-3 h-3 positive" /> Copied!
                  </>
                ) : (
                  <>
                    <KeyIcon className="w-3 h-3" /> Copy cURL
                  </>
                )}
              </button>
            </div>
            <pre style={{ background: 'var(--base)', border: '1px solid var(--line)', borderRadius: '8px', padding: '16px', overflowX: 'auto', fontFamily: 'monospace', fontSize: '12px', color: '#93C5FD' }}>
              {curlExample}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
