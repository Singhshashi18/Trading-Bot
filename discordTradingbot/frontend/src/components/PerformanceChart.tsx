'use client';
import { useMemo, useState } from 'react';
import { money, type Status, type Trade } from '../lib/types';
import { ActivityIcon } from './Icons';

interface Point {
  x: number;
  y: number;
  tradeId: string;
  equity: number;
  time: string;
  pnl: number;
}

export default function PerformanceChart({
  status,
  trades,
}: {
  status: Status | null;
  trades: Trade[];
}) {
  const [hoveredPoint, setHoveredPoint] = useState<Point | null>(null);

  const initialBalance = 25000;
  const currentEquity = status ? Number(status.equity) : initialBalance;
  const targetProfit = Number(status?.daily_target || 1000);
  const lossLimit = Number(status?.daily_loss_limit || 1000);

  const pointsData = useMemo(() => {
    const chronological = [...trades].reverse();
    let runningEquity = initialBalance;
    const history: { equity: number; time: string; pnl: number; tradeId: string }[] = [
      { equity: initialBalance, time: 'Session Open', pnl: 0, tradeId: 'open' },
    ];

    for (const t of chronological) {
      const tradePnl = Number(t.pnl || 0);
      runningEquity += tradePnl;
      history.push({
        equity: runningEquity,
        time: t.created_at ? new Date(t.created_at).toLocaleTimeString() : '',
        pnl: tradePnl,
        tradeId: t.id,
      });
    }

    if (history[history.length - 1].equity !== currentEquity && status) {
      history.push({
        equity: currentEquity,
        time: 'Current',
        pnl: currentEquity - initialBalance,
        tradeId: 'current',
      });
    }

    const minEquity = Math.min(initialBalance - lossLimit - 200, ...history.map((h) => h.equity));
    const maxEquity = Math.max(initialBalance + targetProfit + 200, ...history.map((h) => h.equity));
    const range = maxEquity - minEquity || 1;

    const width = 640;
    const height = 180;
    const paddingX = 40;
    const paddingY = 24;
    const chartW = width - paddingX * 2;
    const chartH = height - paddingY * 2;

    const points: Point[] = history.map((h, i) => {
      const x = paddingX + (history.length > 1 ? (i / (history.length - 1)) * chartW : chartW / 2);
      const y = paddingY + chartH - ((h.equity - minEquity) / range) * chartH;
      return {
        x,
        y,
        tradeId: h.tradeId,
        equity: h.equity,
        time: h.time,
        pnl: h.pnl,
      };
    });

    const baselineY = paddingY + chartH - ((initialBalance - minEquity) / range) * chartH;
    const targetY = paddingY + chartH - ((initialBalance + targetProfit - minEquity) / range) * chartH;
    const lossY = paddingY + chartH - ((initialBalance - lossLimit - minEquity) / range) * chartH;

    const pathD = points.reduce(
      (acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
      ''
    );

    const fillD =
      pathD +
      ` L ${points[points.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${points[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

    return {
      points,
      pathD,
      fillD,
      width,
      height,
      baselineY,
      targetY,
      lossY,
    };
  }, [trades, currentEquity, status, targetProfit, lossLimit]);

  const totalSessionPnl = currentEquity - initialBalance;
  const isPositive = totalSessionPnl >= 0;
  const strokeColor = isPositive ? '#778D7A' : '#E63946';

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
              isPositive
                ? 'border-[#778D7A]/50 bg-[#778D7A]/15 text-[#778D7A]'
                : 'border-[#E63946]/50 bg-[#E63946]/15 text-[#FB7185]'
            }`}
          >
            {isPositive ? '+' : ''}
            {money(totalSessionPnl)} ({((totalSessionPnl / initialBalance) * 100).toFixed(2)}%)
          </span>
          <span className="px-3 py-1 rounded-full text-xs font-bold border border-[#415A77]/40 bg-[#0D1B2A] text-[#8E9AAF]">
            HIGH WATERMARK {money(Math.max(initialBalance, currentEquity))}
          </span>
        </div>
      </div>

      <div className="p-5">
        <div className="flex justify-between items-center mb-2 text-[11px] text-[#8E9AAF] font-medium">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-[#D4C4A8] inline-block rounded" />
            Target +{money(targetProfit)}
          </span>
          <span>Baseline {money(initialBalance)}</span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-[#E63946] inline-block rounded" />
            Halt at −{money(lossLimit)}
          </span>
        </div>

        <div className="relative w-full h-[180px] bg-[#0D1B2A] rounded-xl border border-[#415A77]/40 overflow-hidden">
          <svg
            viewBox={`0 0 ${pointsData.width} ${pointsData.height}`}
            className="w-full h-full block"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="holstEquityGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.25" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Target line */}
            <line
              x1="0"
              y1={pointsData.targetY}
              x2={pointsData.width}
              y2={pointsData.targetY}
              stroke="#D4C4A8"
              strokeDasharray="4 4"
              strokeOpacity="0.4"
              strokeWidth="1"
            />

            {/* Baseline */}
            <line
              x1="0"
              y1={pointsData.baselineY}
              x2={pointsData.width}
              y2={pointsData.baselineY}
              stroke="#415A77"
              strokeWidth="1"
            />

            {/* Loss limit line */}
            <line
              x1="0"
              y1={pointsData.lossY}
              x2={pointsData.width}
              y2={pointsData.lossY}
              stroke="#E63946"
              strokeDasharray="4 4"
              strokeOpacity="0.4"
              strokeWidth="1"
            />

            {/* Area fill */}
            <path d={pointsData.fillD} fill="url(#holstEquityGrad)" />

            {/* Curve path */}
            <path
              d={pointsData.pathD}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Interactive Points */}
            {pointsData.points.map((p, idx) => (
              <circle
                key={p.tradeId + idx}
                cx={p.x}
                cy={p.y}
                r={hoveredPoint?.tradeId === p.tradeId ? 6 : 4}
                fill={strokeColor}
                stroke="#0D1B2A"
                strokeWidth="2"
                className="cursor-pointer transition-all duration-150"
                onMouseEnter={() => setHoveredPoint(p)}
                onMouseLeave={() => setHoveredPoint(null)}
              />
            ))}
          </svg>

          {/* Hover Tooltip */}
          {hoveredPoint && (
            <div
              style={{
                left: `${(hoveredPoint.x / pointsData.width) * 100}%`,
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
