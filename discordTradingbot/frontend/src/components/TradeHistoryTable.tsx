'use client';
import { money, type Trade } from '../lib/types';

export default function TradeHistoryTable({ trades }: { trades: Trade[] }) {
  return (
    <section className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl overflow-hidden shadow-lg mb-6">
      <div className="px-6 py-4 border-b border-[#415A77]/40 bg-[#1B263B]/90 flex justify-between items-center gap-3">
        <h2 className="text-sm font-bold text-[#F4F1DE] tracking-tight">Execution History</h2>
        <span className="text-xs text-[#8E9AAF] font-medium">Newest first &middot; includes entry fees</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse font-mono text-xs">
          <thead>
            <tr className="bg-[#0D1B2A]/60 border-b border-[#415A77]/40 text-[#8E9AAF] text-[10px] uppercase tracking-wider font-semibold">
              <th className="px-5 py-3">Timestamp</th>
              <th className="px-5 py-3">Contract Key</th>
              <th className="px-5 py-3">Side</th>
              <th className="px-5 py-3">Qty</th>
              <th className="px-5 py-3">Fill Price</th>
              <th className="px-5 py-3">Fees</th>
              <th className="px-5 py-3 text-right">Net Realized</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#415A77]/30">
            {trades.map((t) => {
              const isProfit = Number(t.pnl) >= 0;
              return (
                <tr key={t.id} className="hover:bg-[#415A77]/10 transition-colors">
                  <td className="px-5 py-3.5 text-[#8E9AAF] text-[11px] font-sans">
                    {new Date(t.created_at).toLocaleString()}
                  </td>
                  <td className="px-5 py-3.5 font-bold text-[#F4F1DE]">{t.contract_key}</td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        t.side === 'BUY'
                          ? 'bg-[#778D7A]/20 text-[#778D7A] border border-[#778D7A]/40'
                          : 'bg-[#D4C4A8]/20 text-[#D4C4A8] border border-[#D4C4A8]/40'
                      }`}
                    >
                      {t.side}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-[#F4F1DE] font-semibold">{t.quantity}</td>
                  <td className="px-5 py-3.5 text-[#F4F1DE]">{money(t.price)}</td>
                  <td className="px-5 py-3.5 text-[#8E9AAF]">{money(t.fee)}</td>
                  <td
                    className={`px-5 py-3.5 text-right font-bold text-sm ${
                      isProfit ? 'text-[#778D7A]' : 'text-[#FB7185]'
                    }`}
                  >
                    {isProfit ? '+' : ''}
                    {money(t.pnl)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!trades.length && (
        <p className="p-8 text-center text-xs text-[#8E9AAF]">
          No executions recorded in this session.
        </p>
      )}
    </section>
  );
}
