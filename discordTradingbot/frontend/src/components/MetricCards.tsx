'use client';
import { money, type Status } from '../lib/types';

export default function MetricCards({ status }: { status: Status | null }) {
  const pnl = Number(status?.daily_pnl || 0);
  const remainingLoss = Math.max(0, Number(status?.daily_loss_limit || 1000) + Math.min(0, pnl));
  const lossPercent = Math.min(100, Math.max(0, (remainingLoss / Number(status?.daily_loss_limit || 1000)) * 100));

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6" aria-label="Account metrics">
      {/* Account Equity */}
      <article className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
        <div>
          <p className="text-[11px] font-bold text-[#8E9AAF] tracking-wider uppercase mb-1.5">
            ACCOUNT EQUITY
          </p>
          <strong className="text-2xl font-bold font-mono text-[#F4F1DE] block tracking-tight">
            {status ? money(status.equity) : '—'}
          </strong>
        </div>
        <small className="text-xs text-[#8E9AAF] mt-3 block">
          Available cash {status ? money(status.balance) : '—'}
        </small>
      </article>

      {/* Today's Net P&L */}
      <article className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
        <div>
          <p className="text-[11px] font-bold text-[#8E9AAF] tracking-wider uppercase mb-1.5">
            TODAY’S NET P&amp;L
          </p>
          <strong
            className={`text-2xl font-bold font-mono block tracking-tight ${
              pnl >= 0 ? 'text-[#778D7A]' : 'text-[#FB7185]'
            }`}
          >
            {status ? `${pnl > 0 ? '+' : ''}${money(pnl)}` : '—'}
          </strong>
        </div>
        <small className="text-xs text-[#8E9AAF] mt-3 block">
          Target {status ? money(status.daily_target) : '$1,000.00'} &middot; UTC session
        </small>
      </article>

      {/* Daily Loss Capacity */}
      <article className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
        <div>
          <p className="text-[11px] font-bold text-[#8E9AAF] tracking-wider uppercase mb-1.5">
            DAILY LOSS CAPACITY
          </p>
          <strong className="text-2xl font-bold font-mono text-[#D4C4A8] block tracking-tight">
            {status ? money(remainingLoss) : '—'}
          </strong>
          {/* Custom Tailwind progress bar */}
          <div className="w-full bg-[#0D1B2A] h-2 rounded-full mt-2.5 overflow-hidden border border-[#415A77]/40">
            <div
              className={`h-full transition-all duration-300 rounded-full ${
                lossPercent > 50 ? 'bg-[#778D7A]' : lossPercent > 20 ? 'bg-[#D4C4A8]' : 'bg-[#E63946]'
              }`}
              style={{ width: `${status ? lossPercent : 0}%` }}
              role="meter"
              aria-label="Remaining daily loss capacity"
              aria-valuenow={status ? remainingLoss : 0}
              aria-valuemin={0}
              aria-valuemax={Number(status?.daily_loss_limit || 1000)}
            />
          </div>
        </div>
        <small className="text-xs text-[#8E9AAF] mt-3 block">
          Entries halt at −{status ? money(status.daily_loss_limit) : '$1,000.00'}
        </small>
      </article>

      {/* Open Positions */}
      <article className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
        <div>
          <p className="text-[11px] font-bold text-[#8E9AAF] tracking-wider uppercase mb-1.5">
            OPEN POSITIONS
          </p>
          <strong className="text-2xl font-bold font-mono text-[#F4F1DE] block tracking-tight">
            {status?.open_positions ?? '—'}{' '}
            <span className="text-sm font-normal text-[#8E9AAF]">/ 4 max</span>
          </strong>
        </div>
        <small
          className={`text-xs mt-3 block font-semibold ${
            status?.state === 'RUNNING' ? 'text-[#778D7A]' : 'text-[#D4C4A8]'
          }`}
        >
          {status?.state.replaceAll('_', ' ') || 'Awaiting backend'}
        </small>
      </article>
    </section>
  );
}
