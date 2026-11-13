'use client';
import { useState, useEffect, useCallback } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';
import AlertSimulator from '../../components/AlertSimulator';

interface AlertItem {
  id: string;
  time: string;
  rawText: string;
  understoodAs: string;
  note: string;
  status: string;
  author?: string;
}

interface RawAlert {
  id: string;
  time?: string;
  timestamp?: string;
  raw_text?: string;
  rawText?: string;
  understood_as?: string;
  understoodAs?: string;
  note?: string;
  status?: string;
  author?: string;
}

const formatLocalTime = (isoString?: string, fallback?: string): string => {
  if (isoString) {
    try {
      const d = new Date(isoString);
      if (!isNaN(d.getTime())) {
        const localTime = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
        const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
        if (diffSec < 60 && diffSec >= -5) return `Just now · ${localTime}`;
        const diffMin = Math.floor(diffSec / 60);
        if (diffMin < 60) return `${diffMin}m ago · ${localTime}`;
        return `Today ${localTime}`;
      }
    } catch {}
  }
  return fallback || 'Just now';
};

const mapAlert = (a: RawAlert): AlertItem => ({
  id: a.id,
  time: formatLocalTime(a.timestamp, a.time),
  rawText: a.raw_text || a.rawText || '',
  understoodAs: a.understood_as || a.understoodAs || 'Pending analysis',
  note: a.note || 'Discord alert',
  status: a.status || 'Received',
  author: a.author,
});

export default function AlertsPage() {
  const [filter, setFilter] = useState<'All' | 'Ordered' | 'Rejected' | 'Ignored'>('All');
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAlerts = useCallback(() => {
    fetch(`/api/alerts?_t=${Date.now()}`, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } })
      .then((r) => (r.ok ? r.json() : []))
      .then((data: RawAlert[]) => {
        if (Array.isArray(data)) {
          setAlerts(data.map(mapAlert));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 2000);

    const isSecure = window.location.protocol === 'https:';
    const protocol = isSecure ? 'wss:' : 'ws:';
    const wsPort = window.location.port === '3000' ? '8000' : (window.location.port || (isSecure ? '443' : '80'));
    const wsUrl = `${protocol}//${window.location.hostname}:${wsPort}/api/ws`;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl, ['auth.local-test-token-1234567890abcdef', 'trading-v1']);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          const eventType = msg.event || msg.kind;
          if (eventType?.startsWith('ALERT_')) {
            fetchAlerts();
          }
        } catch {}
      };
    } catch {}

    return () => {
      clearInterval(interval);
      if (ws) ws.close();
    };
  }, [fetchAlerts]);

  const filtered = alerts.filter((item) => {
    if (filter === 'All') return true;
    if (filter === 'Ordered') return ['Ordered', 'Filled', 'Applied', 'Processing'].includes(item.status);
    return item.status === filter;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discord Alerts"
        subtitle="Real-time live feed of every trade instruction captured from Discord #trading20 and broker execution state."
      />

      <AlertSimulator token="local-test-token-1234567890abcdef" onSent={() => setTimeout(fetchAlerts, 800)} />

      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-2">
          {(['All', 'Ordered', 'Rejected', 'Ignored'] as const).map((opt) => (
            <button
              key={opt}
              onClick={() => setFilter(opt)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                filter === opt
                  ? 'bg-[#D97757] text-[#FAF9F5]'
                  : 'border border-[#4A4743] bg-transparent text-[#B5B2A7] hover:text-[#FAF9F5]'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs text-[#9C998D]">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Live Scraping Channel #1567443943954583633</span>
        </div>
      </div>

      <div className="space-y-4">
        {filtered.map((item) => (
          <div key={item.id} className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-4 items-start hover:border-[#4A4743] transition-all">
            <div className="md:col-span-5">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[11px] text-[#B5B2A7]">{item.time}</span>
                {item.author && <span className="text-[10px] px-2 py-0.5 rounded bg-[#33312E] text-[#D97757] font-medium">{item.author}</span>}
              </div>
              <p className="text-sm font-semibold text-[#FAF9F5] leading-snug break-words">{item.rawText}</p>
            </div>
            <div className="md:col-span-5">
              <span className="text-[11px] text-[#B5B2A7] block mb-1">Understood as</span>
              <p className="text-sm font-semibold text-[#FAF9F5] leading-snug">{item.understoodAs}</p>
              <p className="text-xs text-[#B5B2A7] mt-0.5">{item.note}</p>
            </div>
            <div className="md:col-span-2 flex md:justify-end items-center">
              <StatusChip status={item.status} />
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-12 text-center text-sm text-[#B5B2A7]">
            {loading ? 'Connecting to live Discord alert stream...' : `No alerts found matching "${filter}".`}
          </div>
        )}
      </div>
    </div>
  );
}
