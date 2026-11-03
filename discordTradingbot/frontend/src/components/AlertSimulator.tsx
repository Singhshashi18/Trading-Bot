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
          Authorization: `Bearer ${token}`,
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
    <div className="panel">
      <div className="panel-heading">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <TerminalIcon className="w-4 h-4 cyan" />
          <h2>Discord Alert Simulator &amp; Tester</h2>
        </div>
        <span className="badge positive">INGESTION READY</span>
      </div>
      <div style={{ padding: '20px' }}>
        <p className="muted" style={{ fontSize: '13px', marginBottom: '16px' }}>
          Test the hybrid regex + AI parser and execution engine with real-time signal injections directly into the ingestion pipeline.
        </p>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              style={{ fontSize: '11px', padding: '6px 12px', minHeight: '32px' }}
              onClick={() => {
                setText(p.alert);
                void send(p.alert);
              }}
              disabled={loading}
            >
              <ZapIcon className="w-3 h-3 cyan" />
              {p.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label htmlFor="sim-author">Author</label>
              <input
                id="sim-author"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                style={{ marginTop: '4px' }}
              />
            </div>
            <div>
              <label htmlFor="sim-channel">Channel Name / ID</label>
              <input
                id="sim-channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                style={{ marginTop: '4px' }}
              />
            </div>
          </div>

          <label htmlFor="sim-text">Alert Message Payload</label>
          <input
            id="sim-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            style={{ fontFamily: 'monospace', marginTop: '4px', marginBottom: '16px' }}
            placeholder="e.g. BTO SPY 510C 05/17 @ 1.80"
            required
          />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="muted" style={{ fontSize: '12px' }}>
              Requires real-time UTC timestamp &middot; 300s SHA-256 deduplication
            </span>
            <button className="primary" disabled={loading || !text.trim()}>
              <ZapIcon className="w-4 h-4" />
              {loading ? 'Transmitting...' : 'Transmit Alert →'}
            </button>
          </div>
        </form>

        {status && (
          <div
            className={`banner ${status.ok ? '' : 'error'}`}
            style={{ marginTop: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            {status.ok ? (
              <CheckCircleIcon className="w-4 h-4 positive" />
            ) : (
              <AlertTriangleIcon className="w-4 h-4 text-danger" />
            )}
            <span>{status.msg}</span>
          </div>
        )}
      </div>
    </div>
  );
}

