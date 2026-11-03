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

  // Compute points chronological
  const pointsData = useMemo(() => {
    // Reverse trades because trades array is latest first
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

    // Always include current equity if different from last trade point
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
      minEquity,
      maxEquity,
    };
  }, [trades, currentEquity, status, targetProfit, lossLimit]);

  const totalSessionPnl = currentEquity - initialBalance;
  const isPositive = totalSessionPnl >= 0;
  const strokeColor = isPositive ? '#10B981' : '#F43F5E';

  return (
    <div className="panel" style={{ marginBottom: '24px' }}>
      <div className="panel-heading">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ActivityIcon className="w-4 h-4 cyan" />
          <h2>Real-Time Session Equity &amp; Trajectory</h2>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span className={`badge ${isPositive ? 'positive' : 'negative'}`}>
            <i className="pulse" />
            {isPositive ? '+' : ''}
            {money(totalSessionPnl)} ({((totalSessionPnl / initialBalance) * 100).toFixed(2)}%)
          </span>
          <span className="badge">
            HIGH WATERMARK {money(Math.max(initialBalance, currentEquity))}
          </span>
        </div>
      </div>

      <div style={{ padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', fontSize: '11px', color: 'var(--muted)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ display: 'inline-block', width: '8px', height: '2px', background: '#10B981' }} />
            Target +{money(targetProfit)}
          </span>
          <span>Baseline {money(initialBalance)}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ display: 'inline-block', width: '8px', height: '2px', background: '#F43F5E' }} />
            Halt at −{money(lossLimit)}
          </span>
        </div>

        <div style={{ position: 'relative', width: '100%', height: '180px', background: 'var(--surface-card)', borderRadius: '8px', border: '1px solid var(--line)', overflow: 'hidden' }}>
          <svg
            viewBox={`0 0 ${pointsData.width} ${pointsData.height}`}
            style={{ width: '100%', height: '100%', display: 'block' }}
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="equityGrad" x1="0%" y1="0%" x2="0%" y2="100%">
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
              stroke="#10B981"
              strokeDasharray="4 4"
              strokeOpacity="0.35"
              strokeWidth="1"
            />

            {/* Baseline */}
            <line
              x1="0"
              y1={pointsData.baselineY}
              x2={pointsData.width}
              y2={pointsData.baselineY}
              stroke="#334155"
              strokeWidth="1"
            />

            {/* Circuit breaker line */}
            <line
              x1="0"
              y1={pointsData.lossY}
              x2={pointsData.width}
              y2={pointsData.lossY}
              stroke="#F43F5E"
              strokeDasharray="4 4"
              strokeOpacity="0.35"
              strokeWidth="1"
            />

            {/* Area fill */}
            <path d={pointsData.fillD} fill="url(#equityGrad)" />

            {/* Curve path */}
            <path
              d={pointsData.pathD}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Points */}
            {pointsData.points.map((p, idx) => (
              <circle
                key={p.tradeId + idx}
                cx={p.x}
                cy={p.y}
                r={hoveredPoint?.tradeId === p.tradeId ? 6 : 4}
                fill={strokeColor}
                stroke="#080C14"
                strokeWidth="2"
                style={{ cursor: 'pointer', transition: 'r 0.15s ease' }}
                onMouseEnter={() => setHoveredPoint(p)}
                onMouseLeave={() => setHoveredPoint(null)}
              />
            ))}
          </svg>

          {/* Hover Tooltip */}
          {hoveredPoint && (
            <div
              style={{
                position: 'absolute',
                left: `${(hoveredPoint.x / pointsData.width) * 100}%`,
                top: `${hoveredPoint.y - 12}px`,
                transform: 'translate(-50%, -100%)',
                background: 'rgba(15, 23, 42, 0.95)',
                border: '1px solid var(--line-strong)',
                borderRadius: '6px',
                padding: '6px 10px',
                fontSize: '11px',
                pointerEvents: 'none',
                whiteSpace: 'nowrap',
                boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
                zIndex: 10,
              }}
            >
              <div style={{ fontWeight: 700, color: '#F8FAFC' }}>
                {money(hoveredPoint.equity)}
              </div>
              <div style={{ color: 'var(--muted)', fontSize: '10px' }}>
                {hoveredPoint.time} {hoveredPoint.pnl !== 0 && `(${hoveredPoint.pnl > 0 ? '+' : ''}${money(hoveredPoint.pnl)})`}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
