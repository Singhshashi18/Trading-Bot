'use client';
import type { TradingEvent } from '../lib/types';
import { TerminalIcon } from './Icons';

export default function LiveAlertStream({ events }: { events: TradingEvent[] }) {
  return (
    <section className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl overflow-hidden shadow-lg mb-6">
      <div className="px-6 py-4 border-b border-[#415A77]/40 bg-[#1B263B]/90 flex justify-between items-center gap-3">
        <div className="flex items-center gap-2">
          <TerminalIcon className="w-4 h-4 text-[#D4C4A8]" />
          <h2 className="text-sm font-bold text-[#F4F1DE] tracking-tight">Live Alert Stream</h2>
        </div>
        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0D1B2A] border border-[#415A77]/50 text-[#778D7A]">
          {events.length} EVENTS
        </span>
      </div>

      <ol aria-label="Recent trading events" className="divide-y divide-[#415A77]/30 max-h-[580px] overflow-y-auto font-mono text-xs p-0 m-0 list-none">
        {events
          .slice()
          .reverse()
          .map((e, i) => {
            const isWarn = e.event.includes('REJECT') || e.event.includes('CIRCUIT');
            return (
              <li key={`${e.timestamp}-${i}`} className="p-4 hover:bg-[#415A77]/10 transition-colors">
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase ${
                      isWarn
                        ? 'bg-[#E63946]/20 text-[#FB7185] border border-[#E63946]/40'
                        : 'bg-[#778D7A]/20 text-[#778D7A] border border-[#778D7A]/40'
                    }`}
                  >
                    {e.event.replaceAll('_', ' ')}
                  </span>
                  <time className="text-[11px] text-[#8E9AAF] font-sans">
                    {e.timestamp ? new Date(e.timestamp).toLocaleTimeString() : '—'}
                  </time>
                </div>
                <pre className="mt-2 p-3 bg-[#0D1B2A] border border-[#415A77]/30 rounded-lg text-[11px] text-[#C2AF8F] overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
                  {typeof e.payload === 'string' ? e.payload : JSON.stringify(e.payload, null, 2)}
                </pre>
              </li>
            );
          })}
      </ol>

      {!events.length && (
        <div className="p-10 text-center text-[#8E9AAF]">
          <h3 className="text-sm font-bold text-[#F4F1DE] mb-1">Listening for Activity</h3>
          <p className="text-xs text-[#8E9AAF]">
            Incoming raw alerts, parsed parameters, fills, and risk events stream here live.
          </p>
        </div>
      )}
    </section>
  );
}
