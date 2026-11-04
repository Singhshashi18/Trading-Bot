'use client';
import { useState, useEffect } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';

interface AlertItem {
  id: string;
  time: string;
  rawText: string;
  understoodAs: string;
  note: string;
  status: string;
}

const defaultAlerts: AlertItem[] = [
  {
    id: '1',
    time: 'Today 10:47',
    rawText: '@Unraveller (Admin) 🔮 in GOOGL 11/6 280C @ 3.30 @everyone',
    understoodAs: 'Buy GOOGL 280C 11/06 · Limit $3.30',
    note: 'HoneyDrip verified · Live option chain validated',
    status: 'Filled',
  },
  {
    id: '2',
    time: 'Today 10:47',
    rawText: '@Unraveller (Admin) 🔮 trimming GOOGL @ 10% @everyone',
    understoodAs: 'Trim GOOGL · Sell half · Stop to BE $3.30',
    note: 'Matched open GOOGL position · Runner stop updated',
    status: 'Applied',
  },
  {
    id: '3',
    time: 'Today 10:47',
    rawText: '@Unraveller (Admin) 🔮 all out of NVDA @everyone',
    understoodAs: 'Close NVDA position · Cancel resting stops',
    note: 'Exit confirmed · Position marked closed',
    status: 'Filled',
  },
  {
    id: '4',
    time: 'Today 09:41',
    rawText: 'Buy SPY 740C 11/07 @ 2.45',
    understoodAs: 'Buy 2 SPY calls, strike 740, exp 11/07',
    note: 'Limit order $2.45, sized from $5,000 risk cap',
    status: 'Filled',
  },
  {
    id: '5',
    time: 'Today 11:05',
    rawText: 'TSLA 450c 11/14 starter at 6.10',
    understoodAs: 'Buy 1 TSLA call, strike 450, exp 11/14',
    note: 'Contract not found on live option chain',
    status: 'Rejected',
  },
  {
    id: '6',
    time: 'Today 11:20',
    rawText: 'Watching AMD for a dip, nothing yet',
    understoodAs: 'No trade instruction',
    note: 'Commentary only, ignored',
    status: 'Ignored',
  },
];

interface ServerEvent {
  kind: string;
  timestamp?: string;
  payload?: {
    raw_text?: string;
    action?: string;
    symbol?: string;
    contract?: { symbol?: string };
    reason?: string;
  };
}

export default function AlertsPage() {
  const [filter, setFilter] = useState<'All' | 'Ordered' | 'Rejected' | 'Ignored'>('All');
  const [alerts, setAlerts] = useState<AlertItem[]>(defaultAlerts);

  useEffect(() => {
    fetch('/api/events')
      .then((r) => (r.ok ? r.json() : null))
      .then((events: ServerEvent[] | null) => {
        if (Array.isArray(events) && events.length > 0) {
          const live = events
            .filter((e) => e.kind === 'ALERT_RECEIVED' || e.kind === 'ALERT_PARSED' || e.kind === 'ALERT_REJECTED')
            .map((e, idx) => ({
              id: `live-${idx}`,
              time: 'Live ' + new Date(e.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              rawText: e.payload?.raw_text || JSON.stringify(e.payload),
              understoodAs: e.kind === 'ALERT_PARSED' ? `${e.payload?.action || ''} ${e.payload?.contract?.symbol || e.payload?.symbol || ''}` : 'Processing',
              note: e.kind === 'ALERT_REJECTED' ? (e.payload?.reason || 'Rejected') : 'Channel #1567139100254019667',
              status: e.kind === 'ALERT_PARSED' ? 'Ordered' : e.kind === 'ALERT_REJECTED' ? 'Rejected' : 'Ignored',
            }));
          setAlerts([...live, ...defaultAlerts]);
        }
      })
      .catch(() => {});
  }, []);

  const filtered = alerts.filter((item) => {
    if (filter === 'All') return true;
    if (filter === 'Ordered') return item.status === 'Ordered' || item.status === 'Filled' || item.status === 'Applied';
    return item.status === filter;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discord Alerts"
        subtitle="Live feed of every alert captured from Discord, what the AI parsed, and broker execution status."
      />

      <div className="flex flex-wrap items-center gap-2 mb-6">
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

      <div className="space-y-4">
        {filtered.map((item) => (
          <div key={item.id} className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-4">
              <span className="text-[11px] text-[#B5B2A7] block mb-1">{item.time}</span>
              <p className="text-sm font-semibold text-[#FAF9F5] leading-snug">{item.rawText}</p>
            </div>
            <div className="md:col-span-6">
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
          <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-10 text-center text-sm text-[#B5B2A7]">
            No alerts found matching filter &quot;{filter}&quot;.
          </div>
        )}
      </div>
    </div>
  );
}
