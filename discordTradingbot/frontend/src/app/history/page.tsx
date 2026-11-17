'use client';
import { useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import Pagination from '../../components/shared/Pagination';
import OrdersPanel from '../../components/OrdersPanel';
import { usePagedResource } from '../../hooks/usePagedResource';
import { useAuth } from '../../context/AuthContext';
import { authHeaders } from '../../lib/auth';
import { Trade, money } from '../../lib/types';

function TradeHistory() {
  const { token } = useAuth();
  const page = usePagedResource<Trade>('history');
  const [exporting, setExporting] = useState(false);
  const exportCSV = () => {
    const quote = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const csv = [
      'Time,Contract,Side,Quantity,Price,Fee,Net PnL',
      ...page.items.map((t) =>
        [t.created_at, t.contract_key, t.side, t.quantity, t.price, t.fee, t.pnl].map(quote).join(',')
      ),
    ].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'trade-history-current-page.csv';
    a.click();
    URL.revokeObjectURL(url);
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
    } catch {
      /* toast omitted — button re-enables */
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#B5B2A7]">
        <span>Recorded executions · newest first · 20 per page</span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page.loading || !page.items.length}
            onClick={exportCSV}
            className="px-3 py-1.5 rounded-lg border border-[#3B3936] text-[#FAF9F5] hover:bg-[#2F2D2A] disabled:opacity-40"
          >
            Export current page
          </button>
          <button
            type="button"
            disabled={exporting || !token}
            onClick={() => void exportAll()}
            className="px-3 py-1.5 rounded-lg border border-[#3B3936] text-[#FAF9F5] hover:bg-[#2F2D2A] disabled:opacity-40"
          >
            {exporting ? 'Exporting…' : 'Export full history CSV'}
          </button>
        </div>
      </div>

      {page.error && (
        <p role="alert" className="text-[#EE8A7B]">
          {page.error}
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#3B3936] bg-[#262523]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="text-[#B5B2A7] border-b border-[#3B3936] bg-[#1E1D1B]">
                {['Time', 'Contract', 'Side', 'Qty', 'Price', 'Fee', 'Net P&L'].map((h) => (
                  <th className="p-4" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {page.items.map((t) => (
                <tr key={t.id} className="border-b border-[#3B3936] hover:bg-[#2F2D2A]/40">
                  <td className="p-4">{new Date(t.created_at).toLocaleString()}</td>
                  <td className="p-4 font-mono">{t.contract_key}</td>
                  <td className="p-4">{t.side}</td>
                  <td className="p-4">{t.quantity}</td>
                  <td className="p-4">{money(t.price)}</td>
                  <td className="p-4">{money(t.fee)}</td>
                  <td className={`p-4 ${Number(t.pnl) >= 0 ? 'text-[#86C79A]' : 'text-[#EE8A7B]'}`}>
                    {money(t.pnl)}
                  </td>
                </tr>
              ))}
              {!page.items.length && (
                <tr>
                  <td className="p-8 text-[#B5B2A7]" colSpan={7}>
                    {page.loading ? 'Loading trade history…' : 'No recorded trades.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination {...page} onPage={page.setOffset} onRefresh={page.refresh} />
      </div>
    </div>
  );
}

export default function HistoryPage() {
  const [tab, setTab] = useState<'trades' | 'orders'>('trades');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trades & Orders"
        subtitle="Recorded trade executions and broker-reported orders. No sample trades."
      />

      <div className="flex gap-1.5 p-1 w-fit bg-[#1E1D1B] border border-[#3B3936] rounded-xl" role="tablist" aria-label="History view">
        <button
          role="tab"
          aria-selected={tab === 'trades'}
          onClick={() => setTab('trades')}
          className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            tab === 'trades' ? 'bg-[#D97757] text-[#FAF9F5]' : 'text-[#B5B2A7] hover:text-[#FAF9F5]'
          }`}
        >
          Trade History
        </button>
        <button
          role="tab"
          aria-selected={tab === 'orders'}
          onClick={() => setTab('orders')}
          className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            tab === 'orders' ? 'bg-[#D97757] text-[#FAF9F5]' : 'text-[#B5B2A7] hover:text-[#FAF9F5]'
          }`}
        >
          Broker Orders
        </button>
      </div>

      {tab === 'trades' ? <TradeHistory /> : <OrdersPanel embedded />}
    </div>
  );
}
