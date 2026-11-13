'use client';
import MetricCards from './MetricCards';
import PerformanceChart from './PerformanceChart';
import ActivePositionsTable from './ActivePositionsTable';
import TradeHistoryTable from './TradeHistoryTable';
import LiveAlertStream from './LiveAlertStream';
import type { Position, Status, Trade, TradingEvent } from '../lib/types';

interface CockpitViewProps {
  status: Status | null;
  positions: Position[];
  trades: Trade[];
  events: TradingEvent[];
  busy: boolean;
  onPositionAction: (position: Position, action: string) => void;
}

export default function CockpitView({
  status,
  positions,
  trades,
  events,
  busy,
  onPositionAction,
}: CockpitViewProps) {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-[11px] font-bold text-[#8E9AAF] tracking-widest uppercase">SESSION OVERVIEW</p>
          <h2 className="text-2xl font-extrabold text-[#F4F1DE] tracking-tight mt-1">Capital, with guardrails.</h2>
        </div>
        <p className="text-xs text-[#8E9AAF]">
          {status
            ? status.paper
              ? 'Paper environment · simulated execution'
              : 'Live environment · real capital'
            : 'Awaiting verified account status'}
        </p>
      </div>

      <MetricCards status={status} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <PerformanceChart status={status} trades={trades} />
          <ActivePositionsTable
            positions={positions}
            busy={busy || !status}
            onAction={onPositionAction}
          />
          <TradeHistoryTable trades={trades} />
        </div>
        <div className="lg:col-span-1">
          <LiveAlertStream events={events} />
        </div>
      </div>
    </>
  );
}

