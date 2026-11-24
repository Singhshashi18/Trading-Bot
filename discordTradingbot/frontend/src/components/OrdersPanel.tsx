'use client';

import { useState } from 'react';
import { usePagedResource } from '../hooks/usePagedResource';
import Pagination from './shared/Pagination';
import PageHeader from './layout/PageHeader';
import StatCard from './shared/StatCard';
import StatusChip from './shared/StatusChip';
import IconButton from './ui/IconButton';
import DeskModal from './ui/DeskModal';
import { InfoIcon, TrashIcon } from './Icons';
import { useAuth } from '../context/AuthContext';
import { useUiPrefs } from '../context/UiPrefsContext';
import { authHeaders } from '../lib/auth';

interface BrokerOrder {
  id: string;
  time?: string;
  created_at?: string;
  contract: string;
  side: string;
  type?: string;
  quantity: number;
  price: string;
  status: string;
  note?: string;
}

export default function OrdersPanel({ embedded = false }: { embedded?: boolean }) {
  const { token } = useAuth();
  const { pushToast } = useUiPrefs();
  const [filter, setFilter] = useState<'ALL' | 'Working' | 'Filled' | 'Cancelled'>('ALL');
  const [busyId, setBusyId] = useState('');
  const [infoOrder, setInfoOrder] = useState<BrokerOrder | null>(null);
  const [cancelOrderRow, setCancelOrderRow] = useState<BrokerOrder | null>(null);
  const page = usePagedResource<BrokerOrder>('orders', `status=${filter}`);
  const orders = page.items;
  const workingCount = orders.filter((o) => o.status === 'Working').length;
  const filledCount = orders.filter((o) => o.status === 'Filled').length;

  const confirmCancel = async () => {
    if (!token || !cancelOrderRow || busyId) return;
    setBusyId(cancelOrderRow.id);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(cancelOrderRow.id)}/cancel`, {
        method: 'POST',
        headers: authHeaders(token),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Cancel failed (HTTP ${res.status})`);
      pushToast(
        `Order ${cancelOrderRow.id.slice(0, 8)}… marked ${data.status || 'submitted'}.`,
        'ok',
        'Order cancelled'
      );
      setCancelOrderRow(null);
      page.refresh();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : 'Broker did not accept the cancel.', 'error', 'Cancel failed');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className={`${embedded ? '' : 'space-y-6'} space-y-6`}>
      {!embedded && (
        <PageHeader
          title="Broker Orders"
          subtitle="Live working limit & stop orders placed with broker"
          statusChip="Broker-reported orders"
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard label="Working on this page" value={String(workingCount)} note="Active limits & stops at broker" />
        <StatCard label="Filled on this page" value={String(filledCount)} note="Executions recorded" valueColor="text-[var(--gain)]" />
        <StatCard label="Matching orders" value={String(page.total)} note="Across all pages" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 p-1 bg-[var(--surface-inset)] border border-[var(--border)] rounded-[var(--radius-sm)] text-xs">
          {(['ALL', 'Working', 'Filled', 'Cancelled'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`desk-focus px-3 py-1.5 rounded-lg font-medium transition-colors ${
                filter === tab ? 'bg-[var(--accent)] text-[var(--text)] shadow-sm' : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {tab === 'ALL' ? 'All Orders' : tab}
            </button>
          ))}
        </div>
        <p className="text-xs text-[var(--muted)]">20 per page · filter applied server-side</p>
      </div>

      {page.error && <p role="alert" className="text-[var(--loss-text)] text-xs">{page.error}</p>}

      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-inset)] text-[11px] font-semibold text-[var(--muted)] tracking-wider uppercase">
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Contract</th>
                <th className="py-3 px-4">Side</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Qty</th>
                <th className="py-3 px-4">Price</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Notes</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] text-xs">
              {orders.map((ord) => (
                <tr
                  key={ord.id}
                  role="button"
                  tabIndex={0}
                  className="desk-row-clickable transition-colors"
                  onClick={() => setInfoOrder(ord)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInfoOrder(ord);
                    }
                  }}
                >
                  <td className="py-3.5 px-4 font-mono text-[var(--muted)]">
                    {ord.created_at ? new Date(ord.created_at).toLocaleString() : ord.time || '—'}
                  </td>
                  <td className="py-3.5 px-4 font-mono font-semibold text-[var(--text)]">{ord.contract}</td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        String(ord.side).toLowerCase() === 'buy'
                          ? 'bg-[rgba(134,199,154,0.15)] text-[var(--gain)]'
                          : 'bg-[rgba(238,138,123,0.15)] text-[var(--loss)]'
                      }`}
                    >
                      {ord.side}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded bg-[var(--surface-2)] text-[var(--text)] text-[11px] font-medium">
                      {ord.type || 'Limit'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-mono font-semibold text-[var(--text)] tabular-nums">{ord.quantity}</td>
                  <td className="py-3.5 px-4 font-mono text-[var(--text)] tabular-nums">{ord.price}</td>
                  <td className="py-3.5 px-4">
                    <StatusChip status={ord.status} />
                  </td>
                  <td className="py-3.5 px-4 text-[var(--muted)] text-[11px] max-w-xs truncate">{ord.note || 'Broker order'}</td>
                  <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1.5">
                      <IconButton label="Order details" onClick={() => setInfoOrder(ord)}>
                        <InfoIcon className="w-3.5 h-3.5" />
                      </IconButton>
                      {ord.status === 'Working' ? (
                        <IconButton
                          label="Cancel / delete order"
                          tone="danger"
                          disabled={busyId === ord.id}
                          onClick={() => setCancelOrderRow(ord)}
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </IconButton>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
              {!orders.length && (
                <tr>
                  <td colSpan={9} className="p-8 text-[var(--muted)]">
                    {page.loading ? 'Loading orders…' : `No matching orders for "${filter}".`}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination {...page} onPage={page.setOffset} onRefresh={page.refresh} />
      </div>

      {infoOrder && (
        <DeskModal
          title="Order details"
          onClose={() => setInfoOrder(null)}
          footer={
            infoOrder.status === 'Working' ? (
              <>
                <button
                  type="button"
                  onClick={() => setInfoOrder(null)}
                  className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold border border-[var(--border-strong)] text-[var(--text)]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCancelOrderRow(infoOrder);
                    setInfoOrder(null);
                  }}
                  className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--loss-bg)] border border-[rgba(138,74,65,0.7)] text-[var(--loss-text)]"
                >
                  Cancel / delete order
                </button>
              </>
            ) : undefined
          }
        >
          <dl className="space-y-2.5 text-xs">
            {[
              ['Order ID', infoOrder.id],
              ['Contract', infoOrder.contract],
              ['Side', infoOrder.side],
              ['Type', infoOrder.type || 'Limit'],
              ['Quantity', String(infoOrder.quantity)],
              ['Price', infoOrder.price],
              ['Status', infoOrder.status],
              ['Note', infoOrder.note || '—'],
              [
                'Time',
                infoOrder.created_at
                  ? new Date(infoOrder.created_at).toLocaleString()
                  : infoOrder.time || '—',
              ],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-[var(--muted)]">{k}</dt>
                <dd className="text-[var(--text)] font-medium text-right break-all">{v}</dd>
              </div>
            ))}
          </dl>
        </DeskModal>
      )}

      {cancelOrderRow && (
        <DeskModal
          title="Cancel working order?"
          onClose={() => setCancelOrderRow(null)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setCancelOrderRow(null)}
                className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold border border-[var(--border-strong)] text-[var(--text)]"
              >
                Keep order
              </button>
              <button
                type="button"
                disabled={busyId === cancelOrderRow.id}
                onClick={() => void confirmCancel()}
                className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--loss-bg)] border border-[rgba(138,74,65,0.7)] text-[var(--loss-text)] disabled:opacity-40"
              >
                {busyId === cancelOrderRow.id ? 'Cancelling…' : 'Cancel order'}
              </button>
            </>
          }
        >
          <p className="text-xs text-[var(--muted)] mb-3">
            Sends a cancel request to the broker for this working order. Filled quantity is not reversed.
          </p>
          <div className="panel-inset p-3 text-xs space-y-1.5">
            <p className="text-[var(--text)] font-medium">{cancelOrderRow.contract}</p>
            <p>
              {cancelOrderRow.side} · {cancelOrderRow.quantity} @ {cancelOrderRow.price}
            </p>
            <p className="font-mono text-[10px] text-[var(--muted)]">{cancelOrderRow.id}</p>
          </div>
        </DeskModal>
      )}
    </div>
  );
}
