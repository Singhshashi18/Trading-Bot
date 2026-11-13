'use client';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';

export default function RiskPage() {
  const limits = [
    { label: 'Maximum position size', value: '$5,000', note: 'Premium paid per trade' },
    { label: 'Stop loss', value: '15%', note: 'On the option premium' },
    { label: 'Profit targets', value: '10-20%', note: 'Partial scale-outs along the way' },
    { label: 'Daily loss limit', value: '$1,000', note: 'Bot pauses new entries when reached' },
    { label: 'Daily profit target', value: '$1,000', note: 'Behaviour at target still to confirm' },
    { label: 'Maximum open positions', value: '4', note: 'Max concurrent active contracts' },
  ];

  const safetyChecks = [
    { title: 'Duplicate order prevention', desc: 'Each Discord message ID is processed once.' },
    { title: 'Live option chain validation', desc: 'The parsed contract must exist before any order is placed.' },
    { title: 'Maximum price allowance', desc: 'Limit orders never exceed the alert price plus the allowance.' },
    { title: 'Broker position sync', desc: 'Local records are reconciled with the broker every 15 seconds.' },
    { title: 'Order status checks', desc: 'Unfilled orders are tracked and cancelled after the set timeout.' },
    { title: 'Manual pause and emergency stop', desc: 'Available on every screen from the top bar.' },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Risk and limits"
        subtitle="The guardrails every order passes before it reaches the broker. Values are the client's starting numbers."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {limits.map((l, i) => (
          <div key={i} className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5 shadow-sm">
            <span className="text-xs text-[#B5B2A7] font-medium block mb-1">{l.label}</span>
            <span className="text-3xl font-serif font-normal text-[#FAF9F5] block mb-2">{l.value}</span>
            <p className="text-xs text-[#B5B2A7]">{l.note}</p>
          </div>
        ))}
      </div>

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
        <h2 className="text-lg font-serif font-medium text-[#FAF9F5] mb-4">Safety checks</h2>
        <div className="divide-y divide-[#3B3936]/60">
          {safetyChecks.map((sc, i) => (
            <div key={i} className="py-3.5 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-xs font-semibold text-[#FAF9F5]">{sc.title}</h3>
                <p className="text-xs text-[#B5B2A7] mt-0.5">{sc.desc}</p>
              </div>
              <StatusChip status="Active" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

