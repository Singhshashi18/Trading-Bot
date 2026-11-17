'use client';
import { useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';
import AlertTimeline from '../../components/AlertTimeline';
import { usePagedResource } from '../../hooks/usePagedResource';
import Pagination from '../../components/shared/Pagination';
import { explainAlertReason, shouldHighlightReason } from '../../lib/alertReason';
import { useAuth } from '../../context/AuthContext';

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
        return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      }
    } catch {
      /* ignore */
    }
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

const toneClass = (tone: string) => {
  switch (tone) {
    case 'reject':
      return 'border-[#EE8A7B]/40 bg-[#3A2220]/70 text-[#F4A99C]';
    case 'ignore':
      return 'border-[#4A4743] bg-[#2F2D2A] text-[#B5B2A7]';
    case 'review':
      return 'border-[#E8C98A]/40 bg-[#3A3220]/70 text-[#E8C98A]';
    case 'ok':
      return 'border-[#86C79A]/30 bg-[#243A2C]/50 text-[#9AD6AC]';
    default:
      return 'border-[#3B3936] bg-[#1F1E1D] text-[#B5B2A7]';
  }
};

export default function AlertsPage() {
  const { token } = useAuth();
  const [filter, setFilter] = useState<'All' | 'Ordered' | 'Rejected' | 'Ignored'>('All');
  const [timelineId, setTimelineId] = useState<string | null>(null);
  const page = usePagedResource<RawAlert>('alerts', `status=${filter}`);
  const alerts = page.items.map(mapAlert);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discord Alerts"
        subtitle="Captured Discord messages with plain-English reject / ignore reasons when something does not trade."
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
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
          <span>20 per page · auto-refresh current page</span>
        </div>
      </div>

      {page.error && (
        <p role="alert" className="text-xs text-[#EE8A7B] bg-[#EE8A7B]/10 border border-[#EE8A7B]/30 rounded-xl px-3 py-2">
          {page.error}
        </p>
      )}

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl overflow-hidden shadow-sm">
        <div className="space-y-0 divide-y divide-[#3B3936]/60">
          {alerts.map((item) => {
            const reason = explainAlertReason(item.note, item.status);
            const highlight = shouldHighlightReason(item.status);
            return (
              <div
                key={item.id}
                className="p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-start hover:bg-[#2F2D2A]/40 transition-all cursor-pointer"
                onClick={() => setTimelineId(item.id)}
                onKeyDown={(e) => e.key === 'Enter' && setTimelineId(item.id)}
                role="button"
                tabIndex={0}
              >
                <div className="md:col-span-5">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] text-[#B5B2A7]">{item.time}</span>
                    {item.author && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-[#33312E] text-[#D97757] font-medium">
                        {item.author}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#FAF9F5] leading-snug break-words">{item.rawText}</p>
                </div>
                <div className="md:col-span-5 space-y-2">
                  <div>
                    <span className="text-[11px] text-[#B5B2A7] block mb-1">Understood as</span>
                    <p className="text-sm font-semibold text-[#FAF9F5] leading-snug">{item.understoodAs}</p>
                  </div>
                  {highlight ? (
                    <div className={`rounded-xl border px-3 py-2 ${toneClass(reason.tone)}`}>
                      <p className="text-[11px] font-semibold uppercase tracking-wide mb-0.5">Why · {reason.title}</p>
                      <p className="text-xs leading-relaxed">{reason.summary}</p>
                      {item.note && item.note !== reason.summary && (
                        <p className="text-[10px] opacity-80 mt-1.5 font-mono break-words">Engine note: {item.note}</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-[#B5B2A7]">{item.note}</p>
                  )}
                </div>
                <div className="md:col-span-2 flex md:justify-end items-center">
                  <StatusChip status={item.status} />
                </div>
              </div>
            );
          })}

          {alerts.length === 0 && (
            <div className="p-12 text-center text-sm text-[#B5B2A7]">
              {page.loading ? 'Connecting to live Discord alert stream…' : `No alerts found matching "${filter}".`}
            </div>
          )}
        </div>
        <Pagination {...page} onPage={page.setOffset} onRefresh={page.refresh} />
      </div>
      {timelineId && token ? (
        <AlertTimeline alertId={timelineId} token={token} onClose={() => setTimelineId(null)} />
      ) : null}
    </div>
  );
}
