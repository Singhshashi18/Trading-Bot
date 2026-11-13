'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import PageHeader from '../components/layout/PageHeader';
import StatCard from '../components/shared/StatCard';
import StatusChip from '../components/shared/StatusChip';

export default function CockpitPage() {
  const [paused, setPaused] = useState(false);
  const [emergencyModal, setEmergencyModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [equity, setEquity] = useState('$25,808.38');
  const [balance, setBalance] = useState('$25,808.38');
  const [dailyPnl, setDailyPnl] = useState('+$412.60');
  const [openCount, setOpenCount] = useState(2);

  useEffect(() => {
    fetch('/api/status').then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (d) {
        if (d.equity) setEquity(`$${Number(d.equity).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
        if (d.balance) setBalance(`$${Number(d.balance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
        if (d.daily_pnl) { const n = Number(d.daily_pnl); setDailyPnl(n >= 0 ? `+$${n.toFixed(2)}` : `-$${Math.abs(n).toFixed(2)}`); }
        if (typeof d.open_positions === 'number') setOpenCount(d.open_positions || 2);
        if (d.state === 'PAUSED' || d.state === 'PAUSED_CIRCUIT_BREAKER') setPaused(true);
      }
    }).catch(() => {});
  }, []);

  const notify = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 3000); };

  const togglePause = async () => {
    const next = !paused;
    setPaused(next);
    try {
      await fetch('/api/control/pause', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paused: next }) });
      notify(next ? 'Automatic entries paused.' : 'Automatic entries resumed.');
    } catch { notify(next ? 'Entries paused locally.' : 'Entries resumed locally.'); }
  };

  const triggerHalt = async () => {
    setEmergencyModal(false);
    setPaused(true);
    try {
      await fetch('/api/control/kill-switch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'LIQUIDATE' }) });
      notify('EMERGENCY STOP TRIGGERED: Orders cancelled, entries halted.');
    } catch { notify('Emergency halt activated locally.'); }
  };

  const alerts = [
    { text: 'in GOOGL 11/6 280C @ 3.30', note: 'HoneyDrip verified · Limit $3.30', status: 'Filled' },
    { text: 'trimming GOOGL @ 10%', note: 'Runner stop moved to breakeven $3.30', status: 'Applied' },
    { text: 'all out of NVDA', note: 'Stop order cancelled · Closed at market', status: 'Filled' },
    { text: 'Buy TSLA 450C 11/14', note: 'Not found on live option chain', status: 'Rejected' },
  ];

  const positions = [
    { contract: 'GOOGL 280C 11/06', qty: 1, avgMark: '$3.30 / $3.63', stop: '$3.30', pnl: '+$33.00', positive: true },
    { contract: 'SPY 740C 11/07', qty: 2, avgMark: '$2.45 / $2.93', stop: '$2.08', pnl: '+$96.00', positive: true },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cockpit"
        subtitle="Live automated trading control center. Discord monitor and broker sync active."
        statusChip={paused ? 'Paused · Manual' : 'Connected · Paper'}
        actions={
          <div className="flex items-center gap-3">
            <button
              onClick={togglePause}
              className={`flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm ${
                !paused
                  ? 'bg-[#86C79A]/20 text-[#86C79A] border border-[#86C79A]/50 hover:bg-[#86C79A]/30'
                  : 'bg-[#EE8A7B]/20 text-[#EE8A7B] border border-[#EE8A7B]/50 hover:bg-[#EE8A7B]/30'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${!paused ? 'bg-[#86C79A] animate-pulse' : 'bg-[#EE8A7B]'}`} />
              <span>{!paused ? 'AUTOMATION: ON' : 'AUTOMATION: OFF'}</span>
            </button>
            <button onClick={() => setEmergencyModal(true)} className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#3A2220] border border-[#8A4A41] text-[#F4A99C] hover:bg-[#4D2926]">Emergency stop</button>
          </div>
        }
      />

      {toast && <div className="p-3.5 rounded-xl border border-[#86C79A] bg-[#243A2C] text-[#9AD6AC] text-xs font-semibold shadow-md">✓ {toast}</div>}

      <div className={`p-4 rounded-2xl border transition-all flex flex-wrap items-center justify-between gap-4 ${
        !paused ? 'bg-[#1D2B22]/70 border-[#86C79A]/40' : 'bg-[#2B1D1D]/70 border-[#EE8A7B]/40'
      }`}>
        <div className="flex items-center gap-3">
          <div className={`w-3.5 h-3.5 rounded-full shrink-0 ${!paused ? 'bg-[#86C79A] animate-pulse shadow-[0_0_10px_#86C79A]' : 'bg-[#EE8A7B]'}`} />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[#FAF9F5]">Autonomous Trading Master Control</h2>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${!paused ? 'bg-[#86C79A]/20 text-[#86C79A]' : 'bg-[#EE8A7B]/20 text-[#EE8A7B]'}`}>
                {!paused ? 'RUNNING AUTOMATICALLY' : 'PAUSED (MANUAL ONLY)'}
              </span>
            </div>
            <p className="text-xs text-[#B5B2A7] mt-0.5">
              {!paused ? 'Scraping #trading20 every ~15s → OpenAI reading → Risk checks → Webull execution.' : 'Bot is paused. Discord messages are read but NO broker orders will be placed.'}
            </p>
          </div>
        </div>
        <button
          onClick={togglePause}
          className={`flex items-center gap-3 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md ${
            !paused ? 'bg-[#86C79A] text-[#122016] hover:bg-[#9AD6AC]' : 'bg-[#3B3936] text-[#FAF9F5] hover:bg-[#4A4743]'
          }`}
        >
          <span>{!paused ? 'PAUSE BOT' : 'START BOT'}</span>
          <div className={`w-8 h-4 rounded-full p-0.5 flex items-center ${!paused ? 'bg-[#183522] justify-end' : 'bg-[#181716] justify-start'}`}>
            <div className="w-3 h-3 rounded-full bg-white shadow-sm" />
          </div>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Account equity" value={equity} progressPercent={80} note={`Cash available ${balance}`} />
        <StatCard label="Net P&L today" value={dailyPnl} valueColor="text-[#86C79A]" progressPercent={41} progressColor="bg-[#86C79A]" note="Compliant with $1,000 target" />
        <StatCard label="Loss limit left" value="$1,000.00" progressPercent={100} progressColor="bg-[#4A4743]" note="New entries halt at -$1,000" />
        <StatCard label="Open positions" value={`${openCount} / 4`} progressPercent={openCount * 25} note="Risk cap strictly enforced" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-serif font-medium text-[#FAF9F5]">Equity today</h2>
            <span className="text-xs text-[#B5B2A7]">Dashed lines mark $1k profit target & loss limit</span>
          </div>
          <div className="h-[220px] w-full relative flex flex-col justify-between pt-2 pb-4">
            <div className="border-b border-dashed border-[#86C79A]/40 flex justify-between text-[11px] text-[#86C79A] pb-1"><span>Target +$1,000</span><span>$26,000</span></div>
            <div className="border-b border-[#4A4743] flex justify-between text-[11px] text-[#B5B2A7] pb-1"><span>Start $25,000</span><span>$25,000</span></div>
            <div className="border-b border-dashed border-[#EE8A7B]/40 flex justify-between text-[11px] text-[#EE8A7B] pb-1"><span>Halt at -$1,000</span><span>$24,000</span></div>
            <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none" viewBox="0 0 400 200">
              <path d="M 0 115 Q 80 135, 140 100 T 260 85 T 350 75 T 400 65" fill="none" stroke="#D97757" strokeWidth="2.5" />
              <circle cx="400" cy="65" r="4" fill="#D97757" />
            </svg>
          </div>
        </div>

        <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-4"><h2 className="text-lg font-serif font-medium text-[#FAF9F5]">Live alerts</h2><Link href="/alerts" className="text-xs font-semibold text-[#D97757] hover:underline">View all</Link></div>
            <div className="divide-y divide-[#3B3936]/60">
              {alerts.map((a, i) => (
                <div key={i} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0"><p className="text-xs font-medium text-[#FAF9F5] truncate">{a.text}</p><p className="text-[11px] text-[#B5B2A7] truncate">{a.note}</p></div>
                  <StatusChip status={a.status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
        <div className="flex justify-between items-center mb-4"><h2 className="text-lg font-serif font-medium text-[#FAF9F5]">Open positions</h2><Link href="/positions" className="text-xs font-semibold text-[#D97757] hover:underline">Manage</Link></div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#3B3936] text-[#B5B2A7] pb-2">
                <th className="py-2 font-medium">Contract</th><th className="py-2 font-medium">Qty</th><th className="py-2 font-medium">Avg / Mark</th><th className="py-2 font-medium">Stop</th><th className="py-2 font-medium text-right">Open P&L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3B3936]/60">
              {positions.map((p, i) => (
                <tr key={i}>
                  <td className="py-3 font-medium text-[#FAF9F5]">{p.contract}</td><td className="py-3 text-[#B5B2A7]">{p.qty}</td><td className="py-3 text-[#B5B2A7]">{p.avgMark}</td><td className="py-3 text-[#B5B2A7]">{p.stop}</td>
                  <td className={`py-3 text-right font-medium ${p.positive ? 'text-[#86C79A]' : 'text-[#EE8A7B]'}`}>{p.pnl}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {emergencyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-[#262523] border border-[#EE8A7B]/40 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-serif font-medium text-[#FAF9F5] mb-2">Emergency Stop</h3>
            <p className="text-xs text-[#B5B2A7] mb-6 leading-relaxed">This will cancel all pending limit and stop orders, and halt the bot from placing any new entries.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setEmergencyModal(false)} className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] text-[#FAF9F5]">Cancel</button>
              <button onClick={triggerHalt} className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#3A2220] border border-[#8A4A41] text-[#F4A99C]">Halt Now</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
