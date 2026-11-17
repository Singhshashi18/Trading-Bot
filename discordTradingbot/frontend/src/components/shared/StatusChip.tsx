'use client';

type ChipType =
  | 'Ordered'
  | 'Filled'
  | 'Applied'
  | 'Rejected'
  | 'Blocked'
  | 'Ignored'
  | 'Active'
  | 'Working'
  | 'Connected'
  | 'Not set up'
  | 'Waiting for access';

interface StatusChipProps {
  status: ChipType | string;
}

export default function StatusChip({ status }: StatusChipProps) {
  let style = 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)]';

  switch (status.toLowerCase()) {
    case 'ordered':
    case 'filled':
    case 'active':
    case 'connected':
      style = 'bg-[var(--gain-bg)] text-[var(--gain-text)] border-[rgba(134,199,154,0.4)]';
      break;
    case 'applied':
      style = 'bg-[#1E3A3A] text-[#86C7C7] border-[rgba(134,199,199,0.4)]';
      break;
    case 'rejected':
    case 'blocked':
      style = 'bg-[var(--loss-bg)] text-[var(--loss-text)] border-[rgba(238,138,123,0.4)]';
      break;
    case 'working':
    case 'partial':
    case 'pending':
    case 'waiting for access':
    case 'not set up':
      style = 'bg-[var(--warn-bg)] text-[var(--warn-text)] border-[rgba(232,201,138,0.4)]';
      break;
    case 'ignored':
    default:
      style = 'bg-[var(--surface-2)] text-[var(--muted)] border-[var(--border-strong)]';
      break;
  }

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${style}`}>
      {status}
    </span>
  );
}
