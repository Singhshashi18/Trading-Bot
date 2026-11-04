'use client';
import { useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';

interface AlertItem {
  id: string;
  time: string;
  rawText: string;
  understoodAs: string;
  note: string;
  status: 'Ordered' | 'Filled' | 'Applied' | 'Rejected' | 'Ignored';
}

const defaultAlerts: AlertItem[] = [
  {
    id: '1',
    time: 'Today 09:41',
    rawText: 'SPY 740c 11/07 in at 2.40, stop 2.04',
    understoodAs: 'Buy 1 SPY call, strike 740, exp 11/07',
    note: 'Limit order $2.45, size from $5,000 cap',
    status: 'Ordered',
  },
  {
    id: '2',
    time: 'Today 10:12',
    rawText: 'Trimming NVDA 190p here, +20%',
    understoodAs: 'Trim NVDA 190P, sell half',
    note: 'Linked to the open NVDA position',
    status: 'Filled',
  },
  {
    id: '3',
    time: 'Today 10:30',
    rawText: 'Move stops to breakeven on SPY',
    understoodAs: 'Stop to average entry on SPY 740C',
    note: 'Stop order replaced at the broker',
    status: 'Applied',
  },
  {
    id: '4',
    time: 'Today 11:05',
    rawText: 'TSLA 450c 11/14 starter at 6.10',
    understoodAs: 'Buy 1 TSLA call, strike 450, exp 11/14',
    note: 'Contract not found on the live option chain',
    status: 'Rejected',
  },
  {
    id: '5',
    time: 'Today 11:20',
    rawText: 'Watching AMD for a dip, nothing yet',
    understoodAs: 'No trade instruction',
    note: 'Commentary only, ignored',
    status: 'Ignored',
  },
  {
    id: '6',
    time: 'Today 17:04',
    rawText: 'all we do in their make every things proper perfect',
    understoodAs: 'No trade instruction',
    note: 'Commentary from yami server #general, ignored',
    status: 'Ignored',
  },
];

export default function AlertsPage() {
  const [filter, setFilter] = useState<'All' | 'Ordered' | 'Rejected' | 'Ignored'>('All');

  const filtered = defaultAlerts.filter((item) => {
    if (filter === 'All') return true;
    if (filter === 'Ordered') return item.status === 'Ordered' || item.status === 'Filled' || item.status === 'Applied';
    return item.status === filter;
  });

  const filterOptions = ['All', 'Ordered', 'Rejected', 'Ignored'] as const;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alerts"
        subtitle="Every message from the alert channel, what the bot understood, and what it did. Sample data shown."
      />

      <div className="flex flex-wrap items-center gap-2 mb-6">
        {filterOptions.map((opt) => (
          <button
            key={opt}
            onClick={() => setFilter(opt)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
              filter === opt
                ? 'bg-[#D97757] text-[#FAF9F5]'
                : 'border border-[#4A4743] bg-transparent text-[#B5B2A7] hover:text-[#FAF9F5] hover:border-[#FAF9F5]'
            }`}
          >
            {opt}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-4 items-start"
          >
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

