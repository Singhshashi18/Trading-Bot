'use client';
import { useState } from 'react';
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

const initialPositions: PositionData[] = [
  {
    id: 'googl-280c',
    contract: 'GOOGL 280C · 11/06',
    openedTime: 'Opened today 10:47 · HoneyDrip alert',
    pnl: '+$33.00',
    positive: true,
    quantity: 1,
    avgMark: '$3.30 / $3.63',
    stop: '$3.30 (Breakeven)',
    scaleOuts: '1 of 2 trimmed at +10%',
    progressPercent: 75,
  },
  {
    id: 'spy-740c',
    contract: 'SPY 740C · 11/07',
    openedTime: 'Opened today 09:41 · paper account',
    pnl: '+$96.00',
    positive: true,
    quantity: 2,
    avgMark: '$2.45 / $2.93',
    stop: '$2.08 (-15%)',
    scaleOuts: 'None yet',
    progressPercent: 68,
  },
];

export default function PositionsPage() {
  const [positions, setPositions] = useState<PositionData[]>(initialPositions);
  const [toast, setToast] = useState<string | null>(null);

  const handleAction = async (contract: string, actionKey: 'TRIM' | 'MOVE_STOP_BREAKEVEN' | 'ALL_OUT', label: string) => {
    setToast(`Instruction "${label}" submitted for ${contract}.`);
    setTimeout(() => setToast(null), 3000);
    try {
      await fetch('/api/positions/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: actionKey, raw_text: `${actionKey} ${contract}` }),
      });
    } catch { /* ignore local error */ }
    if (actionKey === 'ALL_OUT') {
      setPositions((prev) => prev.filter((p) => !p.contract.includes(contract.split(' ')[0])));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Positions"
        subtitle="Active options held right now. Profit targets and stop loss orders update as markets move."
      />

      {toast && (
        <div className="p-3.5 rounded-xl border border-[#86C79A] bg-[#243A2C] text-[#9AD6AC] text-xs font-semibold shadow-md">
          ✓ {toast}
        </div>
      )}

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
              <button onClick={() => handleAction(pos.contract, 'TRIM', 'Trim half')} className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] bg-transparent text-[#FAF9F5] hover:bg-[#2F2D2A]">Trim half</button>
              <button onClick={() => handleAction(pos.contract, 'MOVE_STOP_BREAKEVEN', 'Move stop to breakeven')} className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] bg-transparent text-[#FAF9F5] hover:bg-[#2F2D2A]">Move stop to breakeven</button>
              <button onClick={() => handleAction(pos.contract, 'ALL_OUT', 'Close position')} className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#3A2220] border border-[#8A4A41] text-[#F4A99C] hover:bg-[#4D2926]">Close position</button>
            </div>
          </div>
        ))}

        {positions.length === 0 && (
          <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-12 text-center text-sm text-[#B5B2A7]">
            No open exposure. Validated trades appear here after the broker confirms execution.
          </div>
        )}
      </div>
    </div>
  );
}
