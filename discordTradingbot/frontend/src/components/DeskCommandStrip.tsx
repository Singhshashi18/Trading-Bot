'use client';

import { deskTone, formatDeskState, toneDotClass, toneTextClass } from '../lib/statusTone';
import type { Status } from '../lib/types';

type Props = {
  status: Status | null;
  loading?: boolean;
  busy?: boolean;
  syncedAgoSec?: number | null;
  onPauseToggle: () => void;
  onEmergency: () => void;
};

export default function DeskCommandStrip({
  status,
  loading,
  busy,
  syncedAgoSec,
  onPauseToggle,
  onEmergency,
}: Props) {
  const tone = deskTone(status?.state);
  const paused =
    status?.state === 'PAUSED' ||
    status?.state === 'PAUSED_CIRCUIT_BREAKER' ||
    status?.state === 'EMERGENCY_STOP';
  const latchLocked =
    status?.state === 'EMERGENCY_STOP' || status?.state === 'PAUSED_CIRCUIT_BREAKER';
  const modeLabel = status?.paper ? 'Paper' : 'Live';
  const broker = status?.active_broker ? status.active_broker.toUpperCase() : '—';

  return (
    <div className="panel-elevated sticky top-0 z-10 px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-3 bg-[rgba(35,34,32,0.92)] backdrop-blur-md border border-[var(--border)]">
      <div className="flex items-center gap-3 min-w-0">
        <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${toneDotClass(tone)}`} />
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-sm font-semibold ${toneTextClass(tone)}`}>
              {loading && !status ? 'Connecting…' : formatDeskState(status?.state)}
            </span>
            <span className="text-[11px] text-[var(--muted)]">
              {broker} · {modeLabel}
            </span>
          </div>
          <p className="text-[11px] text-[var(--muted)] truncate">
            {latchLocked
              ? 'New entries latched off until the halt clears.'
              : paused
                ? 'Automation paused — open risk managed, no new entries.'
                : 'Automation live — entries allowed when risk checks pass.'}
            {syncedAgoSec != null ? ` · synced ${syncedAgoSec}s ago` : ''}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy || !status || latchLocked}
          onClick={onPauseToggle}
          className={`desk-focus cursor-pointer px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
            paused
              ? 'bg-[var(--gain)] text-[#122016] hover:brightness-110'
              : 'bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border-strong)] hover:bg-[var(--surface)]'
          }`}
        >
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button
          type="button"
          onClick={onEmergency}
          className="desk-focus cursor-pointer px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--loss-bg)] border border-[rgba(138,74,65,0.7)] text-[var(--loss-text)] hover:bg-[#4d2926]"
        >
          Emergency stop
        </button>
      </div>
    </div>
  );
}
