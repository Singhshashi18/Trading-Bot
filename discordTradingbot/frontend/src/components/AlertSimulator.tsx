'use client';
import { useState } from 'react';
import { TerminalIcon, ZapIcon, CheckCircleIcon, AlertTriangleIcon } from './Icons';

export default function AlertSimulator({
  token,
  onSent,
}: {
  token: string;
  onSent: () => void;
}) {
  const [text, setText] = useState('BTO SPY 510C 05/17 @ 1.80');
  const [author, setAuthor] = useState('AlertsTrader');
  const [channel, setChannel] = useState('discord-options-channel');
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const presets = [
    { label: 'Buy Call (SPY 510C)', alert: 'BTO SPY 510C 05/17 @ 1.80' },
    { label: 'Buy Put (QQQ 440P)', alert: 'BTO QQQ 440P 05/17 @ 2.40' },
    { label: 'Trim 50%', alert: 'TRIM 50%' },
    { label: 'Breakeven Stop', alert: 'MOVE STOP BREAKEVEN' },
    { label: 'Exit / Close All', alert: 'CLOSE ALL' },
  ];

  const send = async (rawText: string) => {
    setLoading(true);
    setStatus(null);
    try {
      const nowIso = new Date().toISOString();
      const res = await fetch('/api/ingest/alert', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          source: 'discord',
          channel_id: channel,
          author: author,
          raw_text: rawText,
          timestamp: nowIso,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || `Ingest failed (${res.status})`);
      }
      setStatus({ ok: true, msg: `Signal queued: Alert ID ${data.alert_id?.slice(0, 12)}...` });
      onSent();
    } catch (err: unknown) {
      setStatus({ ok: false, msg: err instanceof Error ? err.message : 'Alert failed' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl overflow-hidden shadow-lg mb-6">
      <div className="px-6 py-4 border-b border-[#415A77]/40 bg-[#1B263B]/90 flex justify-between items-center gap-3">
        <div className="flex items-center gap-2">
          <TerminalIcon className="w-4 h-4 text-[#D4C4A8]" />
          <h2 className="text-sm font-bold text-[#F4F1DE] tracking-tight">Discord Alert Simulator &amp; Tester</h2>
        </div>
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0D1B2A] border border-[#778D7A]/50 text-[#778D7A]">
          INGESTION READY
        </span>
      </div>

      <div className="p-6">
        <p className="text-xs text-[#8E9AAF] mb-4 leading-relaxed">
          Test the hybrid regex + AI parser and execution engine with real-time signal injections directly into the ingestion pipeline.
        </p>

        <div className="flex gap-2 flex-wrap mb-4">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setText(p.alert);
                void send(p.alert);
              }}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0D1B2A] hover:bg-[#415A77]/30 text-[#F4F1DE] border border-[#415A77]/50 transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <ZapIcon className="w-3 h-3 text-[#D4C4A8]" />
              {p.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-semibold text-[#8E9AAF]">
              <span className="block mb-1.5 text-[#F4F1DE]">Author</span>
              <input
                id="sim-author"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="w-full px-4 py-2 rounded-lg bg-[#0D1B2A] border border-[#415A77]/50 text-[#F4F1DE] focus:outline-none focus:border-[#D4C4A8]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#8E9AAF]">
              <span className="block mb-1.5 text-[#F4F1DE]">Channel Name / ID</span>
              <input
                id="sim-channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="w-full px-4 py-2 rounded-lg bg-[#0D1B2A] border border-[#415A77]/50 text-[#F4F1DE] focus:outline-none focus:border-[#D4C4A8]"
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-[#8E9AAF]">
            <span className="block mb-1.5 text-[#F4F1DE]">Alert Message Payload</span>
            <input
              id="sim-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. BTO SPY 510C 05/17 @ 1.80"
              required
              className="w-full px-4 py-2.5 rounded-lg bg-[#0D1B2A] border border-[#415A77]/50 text-[#F4F1DE] font-mono text-sm focus:outline-none focus:border-[#D4C4A8]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs text-[#8E9AAF]">
              Real-time UTC timestamping &middot; 300s SHA-256 deduplication
            </span>
            <button
              type="submit"
              disabled={loading || !text.trim()}
              className="px-5 py-2.5 rounded-lg text-xs font-bold bg-[#D4C4A8] hover:bg-[#F4F1DE] text-[#0D1B2A] transition-all shadow-md flex items-center gap-2 disabled:opacity-50"
            >
              <ZapIcon className="w-3.5 h-3.5" />
              {loading ? 'Transmitting…' : 'Transmit Alert →'}
            </button>
          </div>
        </form>

        {status && (
          <div
            className={`mt-4 p-3.5 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
              status.ok
                ? 'bg-[#778D7A]/15 border-[#778D7A]/40 text-[#778D7A]'
                : 'bg-[#E63946]/15 border-[#E63946]/40 text-[#FB7185]'
            }`}
          >
            {status.ok ? (
              <CheckCircleIcon className="w-4 h-4 text-[#778D7A]" />
            ) : (
              <AlertTriangleIcon className="w-4 h-4 text-[#FB7185]" />
            )}
            <span>{status.msg}</span>
          </div>
        )}
      </div>
    </div>
  );
}
