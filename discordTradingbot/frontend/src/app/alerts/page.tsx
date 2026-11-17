'use client';

import { useEffect, useRef, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';
import AlertTimeline from '../../components/AlertTimeline';
import EmptyState from '../../components/ui/EmptyState';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { usePagedResource } from '../../hooks/usePagedResource';
import Pagination from '../../components/shared/Pagination';
import { explainAlertReason, shouldHighlightReason } from '../../lib/alertReason';
import { useAuth } from '../../context/AuthContext';
import IconButton from '../../components/ui/IconButton';
import DeskModal from '../../components/ui/DeskModal';
import { InfoIcon } from '../../components/Icons';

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

const severityRail = (status: string) => {
  const s = status.toLowerCase();
  if (s.includes('reject') || s.includes('block')) return 'bg-[var(--loss)]';
  if (s.includes('order') || s.includes('fill') || s.includes('applied')) return 'bg-[var(--gain)]';
  if (s.includes('ignor')) return 'bg-[var(--border-strong)]';
  if (s.includes('pend') || s.includes('work') || s.includes('queue')) return 'bg-[var(--warn)]';
  return 'bg-[var(--accent)]';
};

const toneClass = (tone: string) => {
  switch (tone) {
    case 'reject':
      return 'border-[rgba(238,138,123,0.35)] bg-[var(--loss-bg)] text-[var(--loss-text)]';
    case 'ignore':
      return 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--muted)]';
    case 'review':
      return 'border-[rgba(232,201,138,0.35)] bg-[var(--warn-bg)] text-[var(--warn-text)]';
    case 'ok':
      return 'border-[rgba(134,199,154,0.3)] bg-[var(--gain-bg)] text-[var(--gain-text)]';
    default:
      return 'border-[var(--border)] bg-[var(--surface-inset)] text-[var(--muted)]';
  }
};

export default function AlertsPage() {
  const { token } = useAuth();
  const [filter, setFilter] = useState<'All' | 'Ordered' | 'Rejected' | 'Ignored'>('All');
  const [timelineId, setTimelineId] = useState<string | null>(null);
  const [infoAlert, setInfoAlert] = useState<AlertItem | null>(null);
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set());
  const seenRef = useRef<Set<string>>(new Set());
  const primedRef = useRef(false);
  const page = usePagedResource<RawAlert>('alerts', `status=${filter}`);
  const alerts = page.items.map(mapAlert);

  useEffect(() => {
    if (!alerts.length) return;
    if (!primedRef.current) {
      alerts.forEach((a) => seenRef.current.add(a.id));
      primedRef.current = true;
      return;
    }
    const fresh: string[] = [];
    for (const a of alerts) {
      if (!seenRef.current.has(a.id)) {
        fresh.push(a.id);
        seenRef.current.add(a.id);
      }
    }
    if (!fresh.length) return;
    setFlashIds((prev) => new Set([...prev, ...fresh]));
    const t = window.setTimeout(() => {
      setFlashIds((prev) => {
        const next = new Set(prev);
        fresh.forEach((id) => next.delete(id));
        return next;
      });
    }, 1200);
    return () => window.clearTimeout(t);
  }, [alerts]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Discord Alerts"
        subtitle="Live blotter of captured messages with plain-English reject and ignore reasons."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', 'Ordered', 'Rejected', 'Ignored'] as const).map((opt) => (
            <button
              key={opt}
              onClick={() => setFilter(opt)}
              className={`desk-focus px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                filter === opt
                  ? 'bg-[var(--accent)] text-[var(--text)]'
                  : 'border border-[var(--border-strong)] text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-[11px] text-[var(--muted)]">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--gain)] animate-pulse-subtle" />
          <span>20 / page · auto-refresh</span>
        </div>
      </div>

      {page.error && (
        <p role="alert" className="text-xs text-[var(--loss-text)] bg-[var(--loss-bg)] border border-[rgba(238,138,123,0.3)] rounded-[var(--radius-sm)] px-3 py-2">
          {page.error}
        </p>
      )}

      <div className="panel overflow-hidden">
        <div className="hidden md:grid grid-cols-12 gap-3 px-5 py-2.5 border-b border-[var(--border)] bg-[var(--surface-inset)] text-[10px] uppercase tracking-wide text-[var(--muted)] sticky top-0 z-[1]">
          <div className="col-span-5">Alert</div>
          <div className="col-span-5">Understood / why</div>
          <div className="col-span-2 text-right">Status</div>
        </div>

        {page.loading && !alerts.length ? (
          <TableSkeleton rows={6} />
        ) : alerts.length ? (
          <div className="divide-y divide-[var(--border)]">
            {alerts.map((item) => {
              const reason = explainAlertReason(item.note, item.status);
              const highlight = shouldHighlightReason(item.status);
              return (
                <div
                  key={item.id}
                  className={`relative grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-start px-5 hover:bg-[var(--surface-2)]/50 transition-colors cursor-pointer ${
                    flashIds.has(item.id) ? 'animate-row-flash' : ''
                  }`}
                  style={{ paddingTop: 'var(--row-pad-y)', paddingBottom: 'var(--row-pad-y)' }}
                  onClick={() => setTimelineId(item.id)}
                  onKeyDown={(e) => e.key === 'Enter' && setTimelineId(item.id)}
                  role="button"
                  tabIndex={0}
                >
                  <span className={`absolute left-0 top-0 bottom-0 w-[3px] ${severityRail(item.status)}`} aria-hidden />
                  <div className="md:col-span-5 pl-2">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[11px] text-[var(--muted)] tabular-nums">{item.time}</span>
                      {item.author && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--surface-2)] text-[var(--accent)] font-medium">
                          {item.author}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[var(--text)] leading-snug break-words">{item.rawText}</p>
                  </div>
                  <div className="md:col-span-5 space-y-2 pl-2 md:pl-0">
                    <div>
                      <span className="text-[11px] text-[var(--muted)] block mb-0.5">Understood as</span>
                      <p className="text-sm font-medium text-[var(--text)] leading-snug">{item.understoodAs}</p>
                    </div>
                    {highlight ? (
                      <div className={`rounded-[var(--radius-sm)] border px-3 py-2 ${toneClass(reason.tone)}`}>
                        <p className="text-[11px] font-semibold mb-0.5">Why · {reason.title}</p>
                        <p className="text-xs leading-relaxed">{reason.summary}</p>
                        {item.note && item.note !== reason.summary && (
                          <p className="text-[10px] opacity-80 mt-1.5 font-mono break-words">Engine: {item.note}</p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--muted)]">{item.note}</p>
                    )}
                  </div>
                  <div className="md:col-span-2 flex md:justify-end items-center gap-2 pl-2 md:pl-0">
                    <StatusChip status={item.status} />
                    <IconButton
                      label="Alert info"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInfoAlert(item);
                      }}
                    >
                      <InfoIcon className="w-3.5 h-3.5" />
                    </IconButton>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title={filter === 'All' ? 'Blotter is empty' : `No ${filter.toLowerCase()} alerts`}
            body="New Discord captures appear here with parse and risk outcomes. Use the simulator on this page when you need a dry run."
            actionHref="/sources"
            actionLabel="Check Discord sources"
          />
        )}
        <Pagination {...page} onPage={page.setOffset} onRefresh={page.refresh} />
      </div>

      {infoAlert && (
        <DeskModal
          title="Alert details"
          onClose={() => setInfoAlert(null)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setInfoAlert(null)}
                className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold border border-[var(--border-strong)] text-[var(--text)]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimelineId(infoAlert.id);
                  setInfoAlert(null);
                }}
                className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--accent)] text-[#1f1e1d]"
              >
                Open timeline
              </button>
            </>
          }
        >
          <dl className="space-y-2.5 text-xs">
            {[
              ['Time', infoAlert.time],
              ['Author', infoAlert.author || '—'],
              ['Status', infoAlert.status],
              ['Raw text', infoAlert.rawText || '—'],
              ['Understood as', infoAlert.understoodAs],
              ['Note', infoAlert.note],
              ['ID', infoAlert.id],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[var(--muted)] mb-0.5">{k}</dt>
                <dd className="text-[var(--text)] font-medium break-words">{v}</dd>
              </div>
            ))}
          </dl>
          {shouldHighlightReason(infoAlert.status) && (
            <div className={`mt-3 rounded-[var(--radius-sm)] border px-3 py-2 ${toneClass(explainAlertReason(infoAlert.note, infoAlert.status).tone)}`}>
              <p className="text-[11px] font-semibold mb-0.5">
                Why · {explainAlertReason(infoAlert.note, infoAlert.status).title}
              </p>
              <p className="text-xs">{explainAlertReason(infoAlert.note, infoAlert.status).summary}</p>
            </div>
          )}
        </DeskModal>
      )}

      {timelineId && token ? (
        <AlertTimeline alertId={timelineId} token={token} onClose={() => setTimelineId(null)} />
      ) : null}
    </div>
  );
}
