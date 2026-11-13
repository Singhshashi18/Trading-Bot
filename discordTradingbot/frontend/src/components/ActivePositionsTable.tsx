'use client';
import { money, type Position } from '../lib/types';

export default function ActivePositionsTable({
  positions,
  busy,
  onAction,
}: {
  positions: Position[];
  busy: boolean;
  onAction: (p: Position, action: string) => void;
}) {
  return (
    <section className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl overflow-hidden shadow-lg mb-6">
      <div className="px-6 py-4 border-b border-[#415A77]/40 bg-[#1B263B]/90 flex justify-between items-center gap-3">
        <h2 className="text-sm font-bold text-[#F4F1DE] tracking-tight">Active Positions</h2>
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0D1B2A] border border-[#415A77]/50 text-[#D4C4A8]">
          {positions.length} OPEN
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse font-mono text-xs">
          <thead>
            <tr className="bg-[#0D1B2A]/60 border-b border-[#415A77]/40 text-[#8E9AAF] text-[10px] uppercase tracking-wider font-semibold">
              <th className="px-5 py-3">Contract</th>
              <th className="px-5 py-3">Qty</th>
              <th className="px-5 py-3">Avg / Mark</th>
              <th className="px-5 py-3">Stop</th>
              <th className="px-5 py-3">Open P&amp;L</th>
              <th className="px-5 py-3 text-right">Manage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#415A77]/30">
            {positions.map((p) => {
              const isPnlPositive = Number(p.unrealized_pnl) >= 0;
              return (
                <tr key={p.key} className="hover:bg-[#415A77]/10 transition-colors">
                  <td className="px-5 py-4">
                    <b className="text-sm font-bold text-[#F4F1DE] block">
                      {p.contract.symbol} {p.contract.strike}
                      {p.contract.contract_type === 'CALL' ? 'C' : 'P'}
                    </b>
                    <small className="text-[11px] text-[#8E9AAF] font-normal font-sans">
                      {p.contract.expiry}
                    </small>
                  </td>
                  <td className="px-5 py-4 text-sm font-semibold text-[#F4F1DE]">
                    {p.quantity}
                  </td>
                  <td className="px-5 py-4 text-[#F4F1DE]">
                    {money(p.average_price)} / <span className="text-[#D4C4A8]">{money(p.mark)}</span>
                  </td>
                  <td className="px-5 py-4">
                    <span className="text-[#FB7185] font-semibold">{money(p.stop_price)}</span>
                    <small className="text-[10px] text-[#8E9AAF] font-sans block">
                      {p.stage ? 'Breakeven protected' : 'Protective stop (-15%)'}
                    </small>
                  </td>
                  <td
                    className={`px-5 py-4 text-sm font-bold ${
                      isPnlPositive ? 'text-[#778D7A]' : 'text-[#FB7185]'
                    }`}
                  >
                    {isPnlPositive ? '+' : ''}
                    {money(p.unrealized_pnl)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        disabled={busy}
                        onClick={() => onAction(p, 'TRIM')}
                        aria-label={`Trim 50% ${p.contract.symbol}`}
                        className="px-2.5 py-1 rounded text-xs font-semibold bg-[#D4C4A8]/15 hover:bg-[#D4C4A8] text-[#D4C4A8] hover:text-[#0D1B2A] border border-[#D4C4A8]/60 transition-all disabled:opacity-50"
                      >
                        Trim 50%
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => onAction(p, 'MOVE_STOP_BREAKEVEN')}
                        className="px-2.5 py-1 rounded text-xs font-semibold bg-[#415A77]/20 hover:bg-[#415A77] text-[#F4F1DE] border border-[#415A77]/60 transition-all disabled:opacity-50"
                      >
                        Breakeven stop
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => onAction(p, 'ALL_OUT')}
                        className="px-2.5 py-1 rounded text-xs font-semibold bg-[#E63946]/15 hover:bg-[#E63946] text-[#FB7185] hover:text-white border border-[#E63946]/60 transition-all disabled:opacity-50"
                      >
                        Close now
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!positions.length && (
        <div className="p-10 text-center text-[#8E9AAF]">
          <span className="text-3xl text-[#778D7A] opacity-75 block mb-2">＋</span>
          <h3 className="text-sm font-bold text-[#F4F1DE] mb-1">No Open Exposure</h3>
          <p className="text-xs text-[#8E9AAF]">
            Validated trade alerts appear here after the broker confirms execution.
          </p>
        </div>
      )}
    </section>
  );
}
