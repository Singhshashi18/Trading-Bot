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
    <div className="space-y-6">
      <div className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl overflow-hidden shadow-lg">
        <div className="px-6 py-4 border-b border-[#415A77]/40 bg-[#1B263B]/90 flex justify-between items-center gap-3">
          <div className="flex items-center gap-2">
            <RadioIcon className="w-4 h-4 text-[#D4C4A8]" />
            <h2 className="text-sm font-bold text-[#F4F1DE] tracking-tight">Discord Scraper Bridge Integration</h2>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0D1B2A] border border-[#778D7A]/50 text-[#778D7A]">
            DECOUPLED ARCHITECTURE
          </span>
        </div>

        <div className="p-6">
          <p className="text-sm text-[#8E9AAF] mb-6 leading-relaxed">
            Because you are a member in the private Discord server (not a server admin), the bot cannot use a server-level bot token. Signals are captured securely from your client device and forwarded to the local ingestion API:
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl p-5 shadow-md">
              <div className="flex items-center gap-2.5 mb-3">
                <span className="w-7 h-7 rounded-lg bg-[#D4C4A8] text-[#0D1B2A] font-bold flex items-center justify-center text-xs">
                  1
                </span>
                <strong className="text-sm text-[#F4F1DE]">Chrome / Edge Extension</strong>
              </div>
              <p className="text-xs text-[#8E9AAF] mb-4 leading-relaxed">
                Recommended primary option. Captures messages in Discord Web and forwards them to the local gateway instantly.
              </p>
              <ol className="text-xs text-[#F4F1DE] space-y-1.5 pl-4 list-decimal">
                <li>Open <code className="text-[#D4C4A8]">chrome://extensions</code></li>
                <li>Enable <b>Developer mode</b> (toggle in top right)</li>
                <li>Click <b>Load unpacked</b></li>
                <li>Select folder: <code className="text-[#D4C4A8]">scripts/discord_bridge/chrome_extension/</code></li>
                <li>Open extension popup and save your trading token</li>
              </ol>
            </div>

            <div className="bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl p-5 shadow-md">
              <div className="flex items-center gap-2.5 mb-3">
                <span className="w-7 h-7 rounded-lg bg-[#D4C4A8] text-[#0D1B2A] font-bold flex items-center justify-center text-xs">
                  2
                </span>
                <strong className="text-sm text-[#F4F1DE]">Desktop Notification Listeners</strong>
              </div>
              <p className="text-xs text-[#8E9AAF] mb-3 leading-relaxed">
                Cross-platform native launchers that monitor Discord desktop toast popups without touching Discord internals.
              </p>
              <div className="space-y-2 text-xs font-mono">
                <div className="bg-[#1B263B] p-2.5 rounded-lg border border-[#415A77]/30">
                  <span className="text-[#D4C4A8] font-bold block mb-0.5">Windows 1-Click:</span>
                  <code className="text-[#F4F1DE]">scripts/discord_bridge/start_bridge.bat</code>
                </div>
                <div className="bg-[#1B263B] p-2.5 rounded-lg border border-[#415A77]/30">
                  <span className="text-[#D4C4A8] font-bold block mb-0.5">macOS Launcher:</span>
                  <code className="text-[#F4F1DE]">scripts/discord_bridge/start_bridge.command</code>
                </div>
                <div className="bg-[#1B263B] p-2.5 rounded-lg border border-[#415A77]/30">
                  <span className="text-[#D4C4A8] font-bold block mb-0.5">Linux Shell:</span>
                  <code className="text-[#F4F1DE]">scripts/discord_bridge/start_bridge.sh</code>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-[#415A77]/30 pt-5">
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-2">
                <TerminalIcon className="w-4 h-4 text-[#D4C4A8]" />
                <strong className="text-sm text-[#F4F1DE]">Direct Ingestion Endpoint</strong>
              </div>
              <button
                type="button"
                onClick={() => copy(curlExample, 'curl')}
                className="px-3 py-1 rounded text-xs font-semibold bg-[#415A77]/20 hover:bg-[#415A77] text-[#F4F1DE] border border-[#415A77]/50 transition-colors flex items-center gap-1.5"
              >
                {copied === 'curl' ? (
                  <>
                    <CheckCircleIcon className="w-3.5 h-3.5 text-[#778D7A]" /> Copied!
                  </>
                ) : (
                  <>
                    <KeyIcon className="w-3.5 h-3.5 text-[#D4C4A8]" /> Copy cURL
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl font-mono text-xs text-[#D4C4A8] overflow-x-auto leading-relaxed">
              {curlExample}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
