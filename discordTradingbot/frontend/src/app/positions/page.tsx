'use client';

import { useState } from 'react';
import { usePagedResource } from '../../hooks/usePagedResource';
import Pagination from '../../components/shared/Pagination';
import { Position, money } from '../../lib/types';
import { authHeaders } from '../../lib/auth';
import PageHeader from '../../components/layout/PageHeader';
import IconButton from '../../components/ui/IconButton';
import DeskModal from '../../components/ui/DeskModal';
import EmptyState from '../../components/ui/EmptyState';
import { InfoIcon, PencilIcon, TrashIcon } from '../../components/Icons';
import { useAuth } from '../../context/AuthContext';
import { useUiPrefs } from '../../context/UiPrefsContext';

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
  raw: Position;
}

export default function PositionsPage() {
  const { token } = useAuth();
  const { pushToast } = useUiPrefs();
  const page = usePagedResource<Position>('positions');
  const positions: PositionData[] = page.items.map((p) => ({
    id: p.key,
    contract: `${p.contract.symbol} ${p.contract.strike}${p.contract.contract_type[0]} · ${p.contract.expiry}`,
    openedTime: 'Broker-reconciled position',
    pnl: money(p.unrealized_pnl),
    positive: Number(p.unrealized_pnl) >= 0,
    quantity: p.quantity,
    avgMark: `${money(p.average_price)} / ${money(p.mark)}`,
    stop: money(p.stop_price),
    scaleOuts: `Stage ${p.stage}`,
    progressPercent: Math.max(
      0,
      Math.min(100, ((Number(p.mark) / Number(p.average_price) - 0.85) / 0.35) * 100)
    ),
    raw: p,
  }));

  const [busy, setBusy] = useState(false);
  const [infoPos, setInfoPos] = useState<PositionData | null>(null);
  const [editPos, setEditPos] = useState<PositionData | null>(null);
  const [closePos, setClosePos] = useState<PositionData | null>(null);

  const handleAction = async (
    key: string,
    actionKey: 'TRIM' | 'MOVE_STOP_BREAKEVEN' | 'ALL_OUT',
    label: string
  ) => {
    const position = page.items.find((p) => p.key === key);
    if (!position || busy) return;
    setBusy(true);
    try {
      const response = await fetch('/api/positions/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify({
          action: actionKey,
          contract: position.contract,
          symbol: position.contract.symbol,
          raw_text: `Dashboard ${label}`,
        }),
      });
      if (!response.ok) throw new Error(`Instruction failed (HTTP ${response.status}).`);
      const isClose = actionKey === 'ALL_OUT' || /close/i.test(label);
      pushToast(
        `${label} sent for ${position.contract.symbol}. Check Orders for broker status.`,
        isClose ? 'info' : 'ok',
        isClose ? 'Position close requested' : 'Position updated'
      );
      setEditPos(null);
      setClosePos(null);
      page.refresh();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : 'Position instruction failed.', 'error', 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Positions"
        subtitle="Active options held right now. Use edit for stop/trim, delete to close."
      />

      {page.error && (
        <p role="alert" className="text-xs text-[var(--loss-text)]">
          {page.error}
        </p>
      )}

      <div className="space-y-4">
        {positions.map((pos) => (
          <div
            key={pos.id}
            role="button"
            tabIndex={0}
            className="panel p-5 sm:p-6 cursor-pointer hover:border-[var(--border-strong)] transition-colors"
            onClick={() => setInfoPos(pos)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setInfoPos(pos);
              }
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-display font-medium text-[var(--text)]">{pos.contract}</h3>
                <p className="text-xs text-[var(--muted)]">{pos.openedTime}</p>
              </div>
              <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                <div className="text-right">
                  <span
                    className={`text-base font-semibold tabular-nums ${
                      pos.positive ? 'text-[var(--gain)]' : 'text-[var(--loss)]'
                    }`}
                  >
                    {pos.pnl}
                  </span>
                  <span className="block text-[11px] text-[var(--muted)]">Unrealized P&L</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <IconButton label="Position info" onClick={() => setInfoPos(pos)}>
                    <InfoIcon className="w-3.5 h-3.5" />
                  </IconButton>
                  <IconButton label="Edit position" tone="accent" onClick={() => setEditPos(pos)}>
                    <PencilIcon className="w-3.5 h-3.5" />
                  </IconButton>
                  <IconButton label="Close / delete position" tone="danger" onClick={() => setClosePos(pos)}>
                    <TrashIcon className="w-3.5 h-3.5" />
                  </IconButton>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-[var(--radius-sm)] bg-[var(--surface-inset)] border border-[var(--border)] text-xs mb-4">
              <div>
                <span className="text-[var(--muted)] block mb-1">Contracts</span>
                <span className="text-[var(--text)] font-semibold tabular-nums">{pos.quantity}</span>
              </div>
              <div>
                <span className="text-[var(--muted)] block mb-1">Avg / Mark</span>
                <span className="text-[var(--text)] font-semibold tabular-nums">{pos.avgMark}</span>
              </div>
              <div>
                <span className="text-[var(--muted)] block mb-1">Stop</span>
                <span className="text-[var(--text)] font-semibold tabular-nums">{pos.stop}</span>
              </div>
              <div>
                <span className="text-[var(--muted)] block mb-1">Scale-outs</span>
                <span className="text-[var(--text)] font-semibold">{pos.scaleOuts}</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[var(--muted)] mb-1.5">
                <span>Stop</span>
                <span>Entry</span>
                <span>Target +20%</span>
              </div>
              <div className="w-full h-2 bg-[var(--surface-inset)] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] rounded-full transition-all duration-300"
                  style={{ width: `${pos.progressPercent}%` }}
                />
              </div>
            </div>
          </div>
        ))}

        {positions.length === 0 && (
          <div className="panel">
            <EmptyState
              title={page.loading ? 'Loading positions…' : 'No open exposure'}
              body="Positions appear after broker confirmation."
              actionHref="/"
              actionLabel="Back to cockpit"
            />
          </div>
        )}
      </div>
      <Pagination {...page} onPage={page.setOffset} onRefresh={page.refresh} />

      {infoPos && (
        <DeskModal title="Position details" onClose={() => setInfoPos(null)}>
          <dl className="space-y-2.5 text-xs">
            {[
              ['Contract', infoPos.contract],
              ['Quantity', String(infoPos.quantity)],
              ['Avg / Mark', infoPos.avgMark],
              ['Stop', infoPos.stop],
              ['Unrealized P&L', infoPos.pnl],
              ['Scale-outs', infoPos.scaleOuts],
              ['Key', infoPos.id],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-[var(--muted)]">{k}</dt>
                <dd className="text-[var(--text)] font-medium text-right break-all">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[11px] text-[var(--muted)]">
            Stops are software-monitored unless the broker path places a native stop. Use Edit to trim or move stop to
            breakeven.
          </p>
        </DeskModal>
      )}

      {editPos && (
        <DeskModal
          title="Edit position"
          onClose={() => setEditPos(null)}
          footer={
            <button
              type="button"
              onClick={() => setEditPos(null)}
              className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold border border-[var(--border-strong)] text-[var(--text)]"
            >
              Close
            </button>
          }
        >
          <p className="text-xs mb-3">
            Choose a management instruction for <span className="text-[var(--text)] font-medium">{editPos.contract}</span>.
          </p>
          <div className="space-y-2">
            <button
              disabled={busy}
              onClick={() => void handleAction(editPos.id, 'TRIM', 'Trim half')}
              className="desk-focus w-full text-left px-3.5 py-3 rounded-[var(--radius-sm)] border border-[var(--border)] hover:bg-[var(--surface-2)] text-xs"
            >
              <span className="block text-[var(--text)] font-semibold mb-0.5">Trim half</span>
              <span className="text-[var(--muted)]">Sell ~50% of the open quantity at market.</span>
            </button>
            <button
              disabled={busy}
              onClick={() => void handleAction(editPos.id, 'MOVE_STOP_BREAKEVEN', 'Move stop to breakeven')}
              className="desk-focus w-full text-left px-3.5 py-3 rounded-[var(--radius-sm)] border border-[var(--border)] hover:bg-[var(--surface-2)] text-xs"
            >
              <span className="block text-[var(--text)] font-semibold mb-0.5">Move stop to breakeven</span>
              <span className="text-[var(--muted)]">Raise the software stop to average entry.</span>
            </button>
          </div>
        </DeskModal>
      )}

      {closePos && (
        <DeskModal
          title="Close position?"
          onClose={() => setClosePos(null)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setClosePos(null)}
                className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold border border-[var(--border-strong)] text-[var(--text)]"
              >
                Keep open
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAction(closePos.id, 'ALL_OUT', 'Close position')}
                className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--loss-bg)] border border-[rgba(138,74,65,0.7)] text-[var(--loss-text)] disabled:opacity-40"
              >
                {busy ? 'Submitting…' : 'Close all'}
              </button>
            </>
          }
        >
          <p className="text-xs mb-3">
            Submits an all-out exit for this contract. This cannot be undone from the desk once the broker accepts.
          </p>
          <div className="panel-inset p-3 text-xs space-y-1">
            <p className="text-[var(--text)] font-medium">{closePos.contract}</p>
            <p>
              Qty {closePos.quantity} · P&L {closePos.pnl}
            </p>
          </div>
        </DeskModal>
      )}
    </div>
  );
}
