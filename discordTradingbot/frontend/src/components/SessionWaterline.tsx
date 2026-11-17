'use client';

import { money } from '../lib/format';

type Props = {
  equity: number;
  startEquity: number;
  dailyTarget: number;
  dailyLossLimit: number;
  loading?: boolean;
};

export default function SessionWaterline({
  equity,
  startEquity,
  dailyTarget,
  dailyLossLimit,
  loading,
}: Props) {
  const target = startEquity + dailyTarget;
  const halt = startEquity - dailyLossLimit;
  const min = Math.min(halt, equity, startEquity) - Math.max(dailyTarget, dailyLossLimit, 1) * 0.08;
  const max = Math.max(target, equity, startEquity) + Math.max(dailyTarget, dailyLossLimit, 1) * 0.08;
  const span = Math.max(max - min, 1);
  const y = (v: number) => 100 - ((v - min) / span) * 100;
  const currentY = y(equity);
  const startY = y(startEquity);
  const targetY = y(target);
  const haltY = y(halt);

  const levels = [
    { label: `Target +${money(dailyTarget)}`, value: target, tone: 'var(--gain)', y: targetY },
    { label: 'Current', value: equity, tone: 'var(--accent)', y: currentY },
    { label: 'Session start', value: startEquity, tone: 'var(--muted)', y: startY },
    { label: `Halt −${money(dailyLossLimit)}`, value: halt, tone: 'var(--loss)', y: haltY },
  ];

  return (
    <div className="panel p-5 sm:p-6 h-full">
      <div className="flex items-baseline justify-between gap-3 mb-5">
        <h2 className="text-lg font-display font-medium tracking-tight text-[var(--text)]">Session levels</h2>
        <span className="text-[11px] text-[var(--muted)]">Equity vs start / target / halt</span>
      </div>

      {loading ? (
        <div className="h-44 skeleton" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-5 items-stretch">
          <div className="relative h-44 rounded-[var(--radius-sm)] bg-[var(--surface-inset)] border border-[var(--border)] overflow-hidden">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
              <defs>
                <linearGradient id="waterFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(217,119,87,0.28)" />
                  <stop offset="100%" stopColor="rgba(217,119,87,0.02)" />
                </linearGradient>
              </defs>
              <rect x="0" y={currentY} width="100" height={100 - currentY} fill="url(#waterFill)" />
              <line x1="0" y1={targetY} x2="100" y2={targetY} stroke="var(--gain)" strokeWidth="0.6" strokeDasharray="2 2" opacity="0.85" />
              <line x1="0" y1={startY} x2="100" y2={startY} stroke="var(--muted)" strokeWidth="0.5" opacity="0.55" />
              <line x1="0" y1={haltY} x2="100" y2={haltY} stroke="var(--loss)" strokeWidth="0.6" strokeDasharray="2 2" opacity="0.85" />
              <line x1="0" y1={currentY} x2="100" y2={currentY} stroke="var(--accent)" strokeWidth="1.2" />
            </svg>
            <div className="absolute left-3 top-3 text-[10px] uppercase tracking-wide text-[var(--muted)]">
              Waterline
            </div>
            <div className="absolute right-3 bottom-3 tabular-money text-sm text-[var(--accent)]">
              {money(equity)}
            </div>
          </div>

          <ul className="space-y-2.5 self-center">
            {levels.map((row) => (
              <li key={row.label} className="flex items-center justify-between gap-3 text-xs">
                <span className="flex items-center gap-2 min-w-0">
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ background: row.tone }} />
                  <span className="text-[var(--muted)] truncate">{row.label}</span>
                </span>
                <span className="tabular-money text-[var(--text)]" style={{ color: row.tone }}>
                  {money(row.value)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
