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
    id: 'spy-740c',
    contract: 'SPY 740C · 11/07',
    openedTime: 'Opened today 09:41 · paper account',
    pnl: '+$96.00',
    positive: true,
    quantity: 2,
    avgMark: '$2.40 / $2.88',
    stop: '$2.04 (-15%)',
    scaleOuts: 'None yet',
    progressPercent: 68,
  },
  {
    id: 'nvda-190p',
    contract: 'NVDA 190P · 11/14',
    openedTime: 'Opened today 09:58 · paper account',
    pnl: '+$30.00',
    positive: true,
    quantity: 1,
    avgMark: '$3.10 / $3.40',
    stop: '$2.64 (-15%)',
    scaleOuts: '1 of 2 sold at +20%',
    progressPercent: 55,
  },
];

export default function PositionsPage() {
  const [positions, setPositions] = useState<PositionData[]>(initialPositions);
  const [toast, setToast] = useState<string | null>(null);

  const handleAction = (id: string, action: string) => {
    setToast(`Instruction "${action}" submitted for ${id}.`);
    setTimeout(() => setToast(null), 3000);
    if (action === 'Close position') {
      setPositions((prev) => prev.filter((p) => p.id !== id));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Positions"
        subtitle="Open contracts, their stops, and the scale-outs already taken. Sample data shown."
      />

      {toast && (
        <div className="p-3 rounded-xl border border-[#86C79A] bg-[#243A2C] text-[#9AD6AC] text-xs font-semibold">
          {toast}
        </div>
      )}

      <div className="space-y-6">
        {positions.map((pos) => (
          <div key={pos.id} className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
              <div>
                <h2 className="text-xl font-serif font-medium text-[#FAF9F5]">{pos.contract}</h2>
                <p className="text-xs text-[#B5B2A7] mt-0.5">{pos.openedTime}</p>
              </div>
              <span className={`text-2xl font-serif font-medium ${pos.positive ? 'text-[#86C79A]' : 'text-[#EE8A7B]'}`}>
                {pos.pnl}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-[#3B3936]/60 text-xs mb-4">
              <div>
                <span className="text-[#B5B2A7] block mb-1">Quantity</span>
                <span className="text-[#FAF9F5] font-semibold">{pos.quantity}</span>
              </div>
              <div>
                <span className="text-[#B5B2A7] block mb-1">Average / Mark</span>
                <span className="text-[#FAF9F5] font-semibold">{pos.avgMark}</span>
              </div>
              <div>
                <span className="text-[#B5B2A7] block mb-1">Stop</span>
                <span className="text-[#FAF9F5] font-semibold">{pos.stop}</span>
              </div>
              <div>
                <span className="text-[#B5B2A7] block mb-1">Scale-outs</span>
                <span className="text-[#FAF9F5] font-semibold">{pos.scaleOuts}</span>
              </div>
            </div>

            <div className="mb-6">
              <div className="flex justify-between text-[11px] text-[#B5B2A7] mb-1.5">
                <span>Stop</span>
                <span>Entry</span>
                <span>Target +20%</span>
              </div>
              <div className="w-full h-2 bg-[#3B3936] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#D97757] rounded-full transition-all duration-300"
                  style={{ width: `${pos.progressPercent}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => handleAction(pos.contract, 'Trim half')}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] bg-transparent text-[#FAF9F5] hover:bg-[#2F2D2A] transition-colors"
              >
                Trim half
              </button>
              <button
                onClick={() => handleAction(pos.contract, 'Move stop to breakeven')}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] bg-transparent text-[#FAF9F5] hover:bg-[#2F2D2A] transition-colors"
              >
                Move stop to breakeven
              </button>
              <button
                onClick={() => handleAction(pos.id, 'Close position')}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#3A2220] border border-[#8A4A41] text-[#F4A99C] hover:bg-[#4D2926] transition-colors"
              >
                Close position
              </button>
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

