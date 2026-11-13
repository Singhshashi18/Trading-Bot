'use client';
import type { Status } from '../lib/types';
import { SlidersIcon, ZapIcon, AlertTriangleIcon } from './Icons';

export default function BotStatusBar({
  status,
  connected,
  busy,
  onPause,
  onKill,
  onSettings,
}: {
  status: Status | null;
  connected: boolean;
  busy: boolean;
  onPause: () => void;
  onKill: () => void;
  onSettings: () => void;
}) {
  return (
    <header className="bg-[#1B263B]/90 backdrop-blur-md border border-[#415A77]/40 rounded-2xl px-6 py-4 flex flex-wrap items-center justify-between gap-4 mb-6 shadow-xl">
      <div className="flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#D4C4A8] to-[#C2AF8F] text-[#0D1B2A] font-black flex items-center justify-center text-xl shadow-lg border border-[#F4F1DE]/20">
          D
        </div>
        <div>
          <h1 className="text-lg font-bold text-[#F4F1DE] tracking-tight">Trading Cockpit</h1>
          <p className="text-[11px] font-semibold text-[#8E9AAF] uppercase tracking-wider">
            Deshann Jackson &middot; Options Automation Desk
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 flex-wrap">
        {/* Gateway connection pill */}
        <span
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${
            connected
              ? 'border-[#778D7A]/50 bg-[#778D7A]/15 text-[#778D7A]'
              : 'border-[#E63946]/50 bg-[#E63946]/15 text-[#FB7185]'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              connected ? 'bg-[#778D7A] animate-pulse-subtle' : 'bg-[#E63946]'
            }`}
          />
          {connected ? 'Live Gateway' : 'Reconnecting'}
        </span>

        {/* Broker Mode Pill */}
        <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border border-[#415A77]/40 bg-[#0D1B2A] text-[#D4C4A8]">
          {status
            ? `${status.active_broker.toUpperCase()} · ${status.paper ? 'PAPER' : 'LIVE'}`
            : 'CONNECTING'}
        </span>

        {/* Settings button */}
        <button
          onClick={onSettings}
          disabled={busy}
          className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#1B263B] hover:bg-[#415A77]/40 text-[#F4F1DE] border border-[#415A77]/50 transition-colors flex items-center gap-1.5 disabled:opacity-50"
        >
          <SlidersIcon className="w-3.5 h-3.5 text-[#D4C4A8]" />
          Settings
        </button>

        {/* Pause / Resume button */}
        <button
          disabled={busy || !status || !['RUNNING', 'PAUSED'].includes(status.state)}
          onClick={onPause}
          className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#1B263B] hover:bg-[#415A77]/40 text-[#F4F1DE] border border-[#415A77]/50 transition-colors flex items-center gap-1.5 disabled:opacity-50"
        >
          <ZapIcon className="w-3.5 h-3.5 text-[#D4C4A8]" />
          {status?.state === 'PAUSED' ? 'Resume entries' : 'Pause entries'}
        </button>

        {/* Emergency Stop Button */}
        <button
          onClick={onKill}
          disabled={busy || !status}
          className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#E63946]/20 hover:bg-[#E63946] text-[#FB7185] hover:text-white border border-[#E63946] transition-all duration-200 flex items-center gap-1.5 shadow-md disabled:opacity-50"
        >
          <AlertTriangleIcon className="w-3.5 h-3.5" />
          Emergency stop
        </button>
      </div>
    </header>
  );
}
