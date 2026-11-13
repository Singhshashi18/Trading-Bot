'use client';
import { useState } from 'react';
import { money, type Status, type Trade } from '../lib/types';
import { ActivityIcon } from './Icons';
import { usePerformanceCurve, type PerformancePoint } from '../hooks/usePerformanceCurve';

export default function PerformanceChart({
  status,
  trades,
}: {
  status: Status | null;
  trades: Trade[];
}) {
  const [hoveredPoint, setHoveredPoint] = useState<PerformancePoint | null>(null);
  const chart = usePerformanceCurve(status, trades);

  return (
    <section className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl overflow-hidden shadow-lg mb-6">
      <div className="px-6 py-4 border-b border-[#415A77]/40 bg-[#1B263B]/90 flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-2">
          <ActivityIcon className="w-4 h-4 text-[#D4C4A8]" />
          <h2 className="text-sm font-bold text-[#F4F1DE] tracking-tight">Real-Time Equity Trajectory</h2>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border ${
              chart.isPositive
                ? 'border-[#778D7A]/50 bg-[#778D7A]/15 text-[#778D7A]'
                : 'border-[#E63946]/50 bg-[#E63946]/15 text-[#FB7185]'
            }`}
          >
            {chart.isPositive ? '+' : ''}
            {money(chart.totalSessionPnl)} ({((chart.totalSessionPnl / chart.initialBalance) * 100).toFixed(2)}%)
          </span>
          <span className="px-3 py-1 rounded-full text-xs font-bold border border-[#415A77]/40 bg-[#0D1B2A] text-[#8E9AAF]">
            HIGH WATERMARK {money(Math.max(chart.initialBalance, chart.currentEquity))}
          </span>
        </div>
      </div>

      <div className="p-5">
        <div className="flex justify-between items-center mb-2 text-[11px] text-[#8E9AAF] font-medium">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-[#D4C4A8] inline-block rounded" />
            Target +{money(chart.targetProfit)}
          </span>
          <span>Baseline {money(chart.initialBalance)}</span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-[#E63946] inline-block rounded" />
            Halt at −{money(chart.lossLimit)}
          </span>
        </div>

        <div className="relative w-full h-[180px] bg-[#0D1B2A] rounded-xl border border-[#415A77]/40 overflow-hidden">
          <svg
            viewBox={`0 0 ${chart.width} ${chart.height}`}
            className="w-full h-full block"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="holstEquityGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={chart.strokeColor} stopOpacity="0.25" />
                <stop offset="100%" stopColor={chart.strokeColor} stopOpacity="0.0" />
              </linearGradient>
            </defs>

            <line
              x1="0"
              y1={chart.targetY}
              x2={chart.width}
              y2={chart.targetY}
              stroke="#D4C4A8"
              strokeDasharray="4 4"
              strokeOpacity="0.4"
              strokeWidth="1"
            />
            <line
              x1="0"
              y1={chart.baselineY}
              x2={chart.width}
              y2={chart.baselineY}
              stroke="#415A77"
              strokeWidth="1"
            />
            <line
              x1="0"
              y1={chart.lossY}
              x2={chart.width}
              y2={chart.lossY}
              stroke="#E63946"
              strokeDasharray="4 4"
              strokeOpacity="0.4"
              strokeWidth="1"
            />

            <path d={chart.fillD} fill="url(#holstEquityGrad)" />
            <path
              d={chart.pathD}
              fill="none"
              stroke={chart.strokeColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {chart.points.map((p, idx) => (
              <circle
                key={p.tradeId + idx}
                cx={p.x}
                cy={p.y}
                r={hoveredPoint?.tradeId === p.tradeId ? 6 : 4}
                fill={chart.strokeColor}
                stroke="#0D1B2A"
                strokeWidth="2"
                className="cursor-pointer transition-all duration-150"
                onMouseEnter={() => setHoveredPoint(p)}
                onMouseLeave={() => setHoveredPoint(null)}
              />
            ))}
          </svg>

          {hoveredPoint && (
            <div
              style={{
                left: `${(hoveredPoint.x / chart.width) * 100}%`,
                top: `${hoveredPoint.y - 12}px`,
              }}
              className="absolute -translate-x-1/2 -translate-y-full bg-[#1B263B] border border-[#415A77] rounded-lg px-3 py-1.5 text-xs shadow-xl pointer-events-none whitespace-nowrap z-10"
            >
              <div className="font-bold text-[#F4F1DE] font-mono">
                {money(hoveredPoint.equity)}
              </div>
              <div className="text-[10px] text-[#8E9AAF]">
                {hoveredPoint.time}{' '}
                {hoveredPoint.pnl !== 0 && (
                  <span className={hoveredPoint.pnl > 0 ? 'text-[#778D7A]' : 'text-[#FB7185]'}>
                    ({hoveredPoint.pnl > 0 ? '+' : ''}
                    {money(hoveredPoint.pnl)})
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
