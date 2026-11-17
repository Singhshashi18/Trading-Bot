'use client';
import { useState } from 'react';
import {usePagedResource} from '../../hooks/usePagedResource';
import Pagination from '../../components/shared/Pagination';
import {Position, money} from '../../lib/types';
import {authHeaders} from '../../lib/auth';
import PageHeader from '../../components/layout/PageHeader';

interface PositionData {
  id: string;
  contract: string;
  openedTime: string;
  pnl: string;
  positive: boolean;
  quantity: number;
  avgMark: string;
  stop: string;
  scaleOuts: string;
  progressPercent: number;
}

export default function PositionsPage() {
  const page = usePagedResource<Position>('positions');
  const positions: PositionData[] = page.items.map(p => ({
    id: p.key, contract: `${p.contract.symbol} ${p.contract.strike}${p.contract.contract_type[0]} · ${p.contract.expiry}`,
    openedTime: 'Broker-reconciled position', pnl: money(p.unrealized_pnl), positive: Number(p.unrealized_pnl) >= 0,
    quantity: p.quantity, avgMark: `${money(p.average_price)} / ${money(p.mark)}`, stop: money(p.stop_price),
    scaleOuts: `Stage ${p.stage}`, progressPercent: Math.max(0, Math.min(100, (Number(p.mark) / Number(p.average_price) - .85) / .35 * 100)),
  }));
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const handleAction = async (key: string, actionKey: 'TRIM' | 'MOVE_STOP_BREAKEVEN' | 'ALL_OUT', label: string) => {
    const position = page.items.find(p => p.key === key);
    if (!position || busy) return;
    setBusy(true); setToast(null);
    try {
      const response = await fetch('/api/positions/action', {
        method: 'POST', headers: {'Content-Type': 'application/json', ...authHeaders()},
        body: JSON.stringify({action: actionKey, contract: position.contract, symbol: position.contract.symbol, raw_text: `Dashboard ${label}`}),
      });
      if (!response.ok) throw new Error(`Instruction failed (HTTP ${response.status}).`);
      setToast(`${label} accepted for ${position.contract.symbol}.`);
      page.refresh();
    } catch (e) { setToast(e instanceof Error ? e.message : 'Instruction failed.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Positions"
        subtitle="Active options held right now. Profit targets and stop loss orders update as markets move."
      />

      {toast && (
        <div role="status" className="p-3.5 rounded-xl border border-[#86C79A] bg-[#243A2C] text-[#9AD6AC] text-xs font-semibold shadow-md">
          {toast}
        </div>
      )}

      {page.error && <p role="alert">{page.error}</p>}
      <div className="space-y-4">
        {positions.map((pos) => (
          <div key={pos.id} className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-serif font-medium text-[#FAF9F5]">{pos.contract}</h3>
                <p className="text-xs text-[#B5B2A7]">{pos.openedTime}</p>
              </div>
              <div className="text-right">
                <span className={`text-base font-mono font-semibold ${pos.positive ? 'text-[#86C79A]' : 'text-[#EE8A7B]'}`}>{pos.pnl}</span>
                <span className="block text-[11px] text-[#B5B2A7]">Unrealized P&L</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-[#1F1E1D]/60 border border-[#3B3936]/60 text-xs mb-4">
              <div><span className="text-[#B5B2A7] block mb-1">Contracts</span><span className="text-[#FAF9F5] font-semibold">{pos.quantity}</span></div>
              <div><span className="text-[#B5B2A7] block mb-1">Avg / Mark</span><span className="text-[#FAF9F5] font-semibold">{pos.avgMark}</span></div>
              <div><span className="text-[#B5B2A7] block mb-1">Stop</span><span className="text-[#FAF9F5] font-semibold">{pos.stop}</span></div>
              <div><span className="text-[#B5B2A7] block mb-1">Scale-outs</span><span className="text-[#FAF9F5] font-semibold">{pos.scaleOuts}</span></div>
            </div>

            <div className="mb-6">
              <div className="flex justify-between text-[11px] text-[#B5B2A7] mb-1.5"><span>Stop</span><span>Entry</span><span>Target +20%</span></div>
              <div className="w-full h-2 bg-[#3B3936] rounded-full overflow-hidden">
                <div className="h-full bg-[#D97757] rounded-full transition-all duration-300" style={{ width: `${pos.progressPercent}%` }} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button disabled={busy || page.loading} onClick={() => handleAction(pos.id, 'TRIM', 'Trim half')} className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] bg-transparent text-[#FAF9F5] hover:bg-[#2F2D2A]">Trim half</button>
              <button disabled={busy || page.loading} onClick={() => handleAction(pos.id, 'MOVE_STOP_BREAKEVEN', 'Move stop to breakeven')} className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] bg-transparent text-[#FAF9F5] hover:bg-[#2F2D2A]">Move stop to breakeven</button>
              <button disabled={busy || page.loading} onClick={() => handleAction(pos.id, 'ALL_OUT', 'Close position')} className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#3A2220] border border-[#8A4A41] text-[#F4A99C] hover:bg-[#4D2926]">Close position</button>
            </div>
          </div>
        ))}

        {positions.length === 0 && (
          <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-12 text-center text-sm text-[#B5B2A7]">
            {page.loading ? 'Loading positions...' : 'No open exposure. Positions appear after broker confirmation.'}
          </div>
        )}
      </div>
      <Pagination {...page} onPage={page.setOffset} onRefresh={page.refresh} />
    </div>
  );
}
