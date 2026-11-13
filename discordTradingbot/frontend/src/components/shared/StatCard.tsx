'use client';

interface StatCardProps {
  label: string;
  value: string;
  valueColor?: string;
  progressPercent?: number;
  progressColor?: string;
  note: string;
}

export default function StatCard({
  label,
  value,
  valueColor = 'text-[#FAF9F5]',
  progressPercent,
  progressColor = 'bg-[#D97757]',
  note,
}: StatCardProps) {
  return (
    <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5 flex flex-col justify-between shadow-sm">
      <span className="text-xs text-[#B5B2A7] font-medium block mb-1">{label}</span>
      <span className={`text-2xl sm:text-3xl font-serif font-normal tracking-tight ${valueColor} block mb-3`}>
        {value}
      </span>
      <div>
        {progressPercent !== undefined && (
          <div className="w-full h-1.5 bg-[#3B3936] rounded-full overflow-hidden mb-2">
            <div
              className={`h-full ${progressColor} transition-all duration-300 rounded-full`}
              style={{ width: `${Math.min(Math.max(progressPercent, 0), 100)}%` }}
            />
          </div>
        )}
        <p className="text-xs text-[#B5B2A7] leading-tight">{note}</p>
      </div>
    </div>
  );
}

