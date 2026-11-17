'use client';

interface StatCardProps {
  label: string;
  value: string;
  valueColor?: string;
  progressPercent?: number;
  progressColor?: string;
  note: string;
  tickKey?: string | number;
}

export default function StatCard({
  label,
  value,
  valueColor = 'text-[var(--text)]',
  progressPercent,
  progressColor = 'bg-[var(--accent)]',
  note,
  tickKey,
}: StatCardProps) {
  return (
    <div className="panel p-5 flex flex-col justify-between min-h-[132px]">
      <span className="text-xs text-[var(--muted)] font-medium block mb-1">{label}</span>
      <span
        key={tickKey ?? value}
        className={`animate-tick text-2xl sm:text-3xl font-semibold tracking-normal tabular-nums ${valueColor} block mb-3`}
      >
        {value}
      </span>
      <div>
        {progressPercent !== undefined && (
          <div className="w-full h-1.5 bg-[var(--surface-inset)] rounded-full overflow-hidden mb-2">
            <div
              className={`h-full ${progressColor} transition-all duration-500 ease-out rounded-full`}
              style={{ width: `${Math.min(Math.max(progressPercent, 0), 100)}%` }}
            />
          </div>
        )}
        <p className="text-xs text-[var(--muted)] leading-tight">{note}</p>
      </div>
    </div>
  );
}
