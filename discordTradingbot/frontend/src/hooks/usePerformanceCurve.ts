import { useMemo } from 'react';
import type { Status, Trade } from '../lib/types';

export interface PerformancePoint {
  x: number;
  y: number;
  tradeId: string;
  equity: number;
  time: string;
  pnl: number;
}

export function usePerformanceCurve(status: Status | null, trades: Trade[]) {
  const initialBalance = 25000;
  const currentEquity = status ? Number(status.equity) : initialBalance;
  const targetProfit = Number(status?.daily_target || 1000);
  const lossLimit = Number(status?.daily_loss_limit || 1000);

  return useMemo(() => {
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

    const points: PerformancePoint[] = history.map((h, i) => {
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

    const totalSessionPnl = currentEquity - initialBalance;
    const isPositive = totalSessionPnl >= 0;
    const strokeColor = isPositive ? '#778D7A' : '#E63946';

    return {
      points,
      pathD,
      fillD,
      width,
      height,
      baselineY,
      targetY,
      lossY,
      initialBalance,
      currentEquity,
      targetProfit,
      lossLimit,
      totalSessionPnl,
      isPositive,
      strokeColor,
    };
  }, [trades, currentEquity, status, targetProfit, lossLimit]);
}

