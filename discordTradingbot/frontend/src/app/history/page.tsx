'use client';

import { useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import Pagination from '../../components/shared/Pagination';
import OrdersPanel from '../../components/OrdersPanel';
import EmptyState from '../../components/ui/EmptyState';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { usePagedResource } from '../../hooks/usePagedResource';
import { useAuth } from '../../context/AuthContext';
import { useUiPrefs } from '../../context/UiPrefsContext';
import { authHeaders } from '../../lib/auth';
import { Trade, money } from '../../lib/types';
import IconButton from '../../components/ui/IconButton';
import DeskModal from '../../components/ui/DeskModal';
import { InfoIcon } from '../../components/Icons';

function downloadText(filename: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function TradeHistory() {
  const { token } = useAuth();
  const { pushToast } = useUiPrefs();
  const page = usePagedResource<Trade>('history');
  const [exporting, setExporting] = useState(false);
  const [infoTrade, setInfoTrade] = useState<Trade | null>(null);

  const exportCSV = () => {
    const quote = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const csv = [
      'Time,Contract,Side,Quantity,Price,Fee,Net PnL',
      ...page.items.map((t) =>
        [t.created_at, t.contract_key, t.side, t.quantity, t.price, t.fee, t.pnl].map(quote).join(',')
      ),
    ].join('\n');
    downloadText('trade-history-current-page.csv', csv, 'text/csv;charset=utf-8');
    pushToast('Current history page saved as CSV.', 'ok', 'Export ready');
  };

  const exportAll = async () => {
    if (!token) return;
    setExporting(true);
    try {
      const res = await fetch('/api/export/history?limit=5000', { headers: authHeaders(token), cache: 'no-store' });
      if (!res.ok) throw new Error(`Export failed (HTTP ${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'trade-history-full.csv';
      a.click();
      URL.revokeObjectURL(url);
      pushToast('Full history CSV downloaded.', 'ok', 'Export ready');
    } catch (e) {
      pushToast(e instanceof Error ? e.message : 'Export failed', 'error', 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const exportDaySheet = () => {
    const today = new Date();
    const dayKey = today.toISOString().slice(0, 10);
    const rows = page.items.filter((t) => String(t.created_at).startsWith(dayKey));
    const source = rows.length ? rows : page.items;
    const gross = source.reduce((sum, t) => sum + Number(t.pnl || 0), 0);
    const fees = source.reduce((sum, t) => sum + Number(t.fee || 0), 0);
    const lines = [
      'ALERT DESK · DAY SHEET',
      `Generated: ${today.toLocaleString()}`,
      `Window: ${rows.length ? dayKey : 'current page (no same-day rows on this page)'}`,
      `Fills: ${source.length}`,
      `Gross P&L: ${money(gross)}`,
      `Fees: ${money(fees)}`,
      `Net: ${money(gross - fees)}`,
      '',
      'Time | Contract | Side | Qty | Price | Fee | P&L',
      ...source.map(
        (t) =>
          `${new Date(t.created_at).toLocaleString()} | ${t.contract_key} | ${t.side} | ${t.quantity} | ${money(t.price)} | ${money(t.fee)} | ${money(t.pnl)}`
      ),
      '',
      '— End of day sheet —',
    ];
    downloadText(`alert-desk-day-sheet-${dayKey}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
    pushToast('Day sheet downloaded.', 'ok', 'Export ready');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted)]">
        <span>Recorded executions · newest first · 20 per page</span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={page.loading || !page.items.length}
            onClick={exportCSV}
            className="desk-focus px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-40"
          >
            Export page
          </button>
          <button
            type="button"
            disabled={!page.items.length}
            onClick={exportDaySheet}
            className="desk-focus px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-40"
          >
            Day sheet
          </button>
          <button
            type="button"
            disabled={exporting || !token}
            onClick={() => void exportAll()}
            className="desk-focus px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-40"
          >
            {exporting ? 'Exporting…' : 'Full CSV'}
          </button>
        </div>
      </div>

      {page.error && (
        <p role="alert" className="text-[var(--loss-text)] text-xs">
          {page.error}
        </p>
      )}

      <div className="panel overflow-hidden">
        {page.loading && !page.items.length ? (
          <TableSkeleton rows={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="text-[var(--muted)] border-b border-[var(--border)] bg-[var(--surface-inset)]">
                  {['Time', 'Contract', 'Side', 'Qty', 'Price', 'Fee', 'Net P&L', ''].map((h) => (
                    <th className="p-4 font-medium" key={h || 'actions'}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {page.items.map((t) => (
                  <tr
                    key={t.id}
                    role="button"
                    tabIndex={0}
                    className="desk-row-clickable border-b border-[var(--border)]"
                    onClick={() => setInfoTrade(t)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setInfoTrade(t);
                      }
                    }}
                  >
                    <td className="p-4" style={{ paddingTop: 'var(--row-pad-y)', paddingBottom: 'var(--row-pad-y)' }}>
                      {new Date(t.created_at).toLocaleString()}
                    </td>
                    <td className="p-4 font-mono">{t.contract_key}</td>
                    <td className="p-4">{t.side}</td>
                    <td className="p-4">{t.quantity}</td>
                    <td className="p-4 tabular-money">{money(t.price)}</td>
                    <td className="p-4 tabular-money">{money(t.fee)}</td>
                    <td className={`p-4 tabular-money ${Number(t.pnl) >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'}`}>
                      {money(t.pnl)}
                    </td>
                    <td className="p-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <IconButton label="Trade details" onClick={() => setInfoTrade(t)}>
                        <InfoIcon className="w-3.5 h-3.5" />
                      </IconButton>
                    </td>
                  </tr>
                ))}
                {!page.items.length && (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState
                        title="No recorded trades"
                        body="Fills show up here after the desk executes. Export becomes available once history exists."
                        actionHref="/"
                        actionLabel="Back to cockpit"
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...page} onPage={page.setOffset} onRefresh={page.refresh} />
      </div>

      {infoTrade && (
        <DeskModal title="Trade details" onClose={() => setInfoTrade(null)}>
          <dl className="space-y-2.5 text-xs">
            {[
              ['Time', new Date(infoTrade.created_at).toLocaleString()],
              ['Contract', infoTrade.contract_key],
              ['Side', infoTrade.side],
              ['Quantity', String(infoTrade.quantity)],
              ['Price', money(infoTrade.price)],
              ['Fee', money(infoTrade.fee)],
              ['Net P&L', money(infoTrade.pnl)],
              ['ID', infoTrade.id],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-[var(--muted)]">{k}</dt>
                <dd className="text-[var(--text)] font-medium text-right break-all">{v}</dd>
              </div>
            ))}
          </dl>
        </DeskModal>
      )}
    </div>
  );
}

export default function HistoryPage() {
  const [tab, setTab] = useState<'trades' | 'orders'>('trades');

  return (
    <div className="space-y-5">
      <PageHeader
        title="Trades & Orders"
        subtitle="Recorded executions and broker-reported orders — no sample fills."
      />

      <div className="flex gap-1 p-1 w-fit bg-[var(--surface-inset)] border border-[var(--border)] rounded-[var(--radius-sm)]" role="tablist" aria-label="History view">
        <button
          role="tab"
          aria-selected={tab === 'trades'}
          onClick={() => setTab('trades')}
          className={`desk-focus px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            tab === 'trades' ? 'bg-[var(--accent)] text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'
          }`}
        >
          Trade history
        </button>
        <button
          role="tab"
          aria-selected={tab === 'orders'}
          onClick={() => setTab('orders')}
          className={`desk-focus px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            tab === 'orders' ? 'bg-[var(--accent)] text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'
          }`}
        >
          Broker orders
        </button>
      </div>

      {tab === 'trades' ? <TradeHistory /> : <OrdersPanel embedded />}
    </div>
  );
}
