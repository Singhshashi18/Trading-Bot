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
  let style = 'bg-[#262523] text-[#B5B2A7] border-[#3B3936]';

  switch (status.toLowerCase()) {
    case 'ordered':
    case 'filled':
    case 'active':
    case 'connected':
      style = 'bg-[#243A2C] text-[#9AD6AC] border-[#86C79A]/40';
      break;
    case 'applied':
      style = 'bg-[#1E3A3A] text-[#86C7C7] border-[#86C7C7]/40';
      break;
    case 'rejected':
    case 'blocked':
      style = 'bg-[#3A2220] text-[#F4A99C] border-[#EE8A7B]/40';
      break;
    case 'working':
    case 'partial':
    case 'pending':
    case 'waiting for access':
    case 'not set up':
      style = 'bg-[#3A3220] text-[#E8C98A] border-[#E8C98A]/40';
      break;
    case 'ignored':
    default:
      style = 'bg-[#2F2D2A] text-[#B5B2A7] border-[#4A4743]';
      break;
  }

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${style}`}>
      {status}
    </span>
  );
}

