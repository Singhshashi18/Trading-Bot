'use client';
import { useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';

export default function SettingsPage() {
  const [mode, setMode] = useState<'paper' | 'live'>('paper');
  const [liveConfirmModal, setLiveConfirmModal] = useState(false);
  const [confirmInput, setConfirmInput] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const [form, setForm] = useState({
    maxPosition: 5000,
    stopLoss: 15,
    dailyLoss: 1000,
    dailyTarget: 1000,
    maxPositions: 4,
    maxPriceAllowance: 2,
  });

  const history = [
    { event: 'Mode set to Paper', time: 'Nov 3, 21:40' },
    { event: 'Stop loss set to 15%', time: 'Nov 3, 21:38' },
    { event: 'Daily loss limit set to $1,000', time: 'Nov 3, 21:37' },
  ];

  const handleModeChange = (targetMode: 'paper' | 'live') => {
    if (targetMode === 'live') {
      setConfirmInput('');
      setLiveConfirmModal(true);
    } else {
      setMode('paper');
      setToast('Switched to Paper Trading Simulator.');
      setTimeout(() => setToast(null), 3000);
    }
  };

  const handleConfirmLive = () => {
    if (confirmInput.trim().toUpperCase() === 'LIVE') {
      setMode('live');
      setLiveConfirmModal(false);
      setToast('LIVE TRADING ACTIVATED. Real broker orders enabled.');
      setTimeout(() => setToast(null), 4000);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Trading mode and the limits the bot follows. Every change is recorded below."
      />

      {toast && (
        <div className="p-3 rounded-xl border border-[#86C79A] bg-[#243A2C] text-[#9AD6AC] text-xs font-semibold">
          {toast}
        </div>
      )}

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-serif font-medium text-[#FAF9F5]">Trading mode</h2>
          <p className="text-xs text-[#B5B2A7] mt-0.5">
            Paper mode trades with simulated money only. This is the safe default.
          </p>
        </div>
        <div className="flex items-center gap-1.5 p-1 bg-[#1F1E1D] border border-[#3B3936] rounded-xl">
          <button
            onClick={() => handleModeChange('paper')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              mode === 'paper' ? 'bg-[#D97757] text-[#1F1E1D]' : 'text-[#B5B2A7] hover:text-[#FAF9F5]'
            }`}
          >
            Paper
          </button>
          <button
            onClick={() => handleModeChange('live')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              mode === 'live' ? 'bg-[#EE8A7B] text-[#1F1E1D]' : 'text-[#B5B2A7] hover:text-[#FAF9F5]'
            }`}
          >
            Live
          </button>
        </div>
      </div>

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
        <h2 className="text-base font-serif font-medium text-[#FAF9F5] mb-4">Limits</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setToast('Risk limits saved successfully.');
            setTimeout(() => setToast(null), 3000);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Maximum position size ($)</label>
              <input type="number" max={5000} value={form.maxPosition} onChange={(e) => setForm({ ...form, maxPosition: Number(e.target.value) })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Stop loss (%)</label>
              <input type="number" max={15} step={0.5} value={form.stopLoss} onChange={(e) => setForm({ ...form, stopLoss: Number(e.target.value) })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Daily loss limit ($)</label>
              <input type="number" max={1000} value={form.dailyLoss} onChange={(e) => setForm({ ...form, dailyLoss: Number(e.target.value) })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Daily profit target ($)</label>
              <input type="number" value={form.dailyTarget} onChange={(e) => setForm({ ...form, dailyTarget: Number(e.target.value) })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Maximum open positions</label>
              <input type="number" max={4} value={form.maxPositions} onChange={(e) => setForm({ ...form, maxPositions: Number(e.target.value) })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Maximum price above alert (%)</label>
              <input type="number" value={form.maxPriceAllowance} onChange={(e) => setForm({ ...form, maxPriceAllowance: Number(e.target.value) })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button type="submit" className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#D97757] text-[#1F1E1D]">Save changes</button>
            <button type="button" onClick={() => setForm({ maxPosition: 5000, stopLoss: 15, dailyLoss: 1000, dailyTarget: 1000, maxPositions: 4, maxPriceAllowance: 2 })} className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] text-[#FAF9F5]">Reset</button>
          </div>
        </form>
      </div>

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
        <h2 className="text-base font-serif font-medium text-[#FAF9F5] mb-4">Change history</h2>
        <div className="divide-y divide-[#3B3936]/60 text-xs">
          {history.map((h, i) => (
            <div key={i} className="py-3 flex justify-between items-center">
              <span className="text-[#FAF9F5]">{h.event}</span>
              <span className="text-[#B5B2A7] font-mono">{h.time}</span>
            </div>
          ))}
        </div>
      </div>

      {liveConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#262523] border border-[#EE8A7B]/40 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-serif font-medium text-[#EE8A7B] mb-2">Switch to Live Trading?</h3>
            <p className="text-xs text-[#B5B2A7] mb-4 leading-relaxed">
              Real capital will be at risk. Orders will be sent directly to your brokerage account with a $5,000 position limit and 15% stop loss.
            </p>
            <label className="block text-xs text-[#FAF9F5] mb-1 font-semibold">Type &quot;LIVE&quot; to confirm:</label>
            <input
              type="text"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder="LIVE"
              className="w-full px-3 py-2 rounded-xl bg-[#1F1E1D] border border-[#EE8A7B]/40 text-xs text-[#FAF9F5] font-mono mb-4 focus:outline-none"
            />
            <div className="flex justify-end gap-3">
              <button onClick={() => setLiveConfirmModal(false)} className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] text-[#FAF9F5]">Cancel</button>
              <button
                disabled={confirmInput.trim().toUpperCase() !== 'LIVE'}
                onClick={handleConfirmLive}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#EE8A7B] text-[#1F1E1D] disabled:opacity-40"
              >
                Confirm Live Mode
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

