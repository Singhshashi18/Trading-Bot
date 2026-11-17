'use client';
import { useState } from 'react';
import { usePagedResource } from '../hooks/usePagedResource';
import Pagination from './shared/Pagination';
import PageHeader from './layout/PageHeader';
import StatCard from './shared/StatCard';
import StatusChip from './shared/StatusChip';
import { useAuth } from '../context/AuthContext';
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
  const [filter, setFilter] = useState<'ALL' | 'Working' | 'Filled' | 'Cancelled'>('ALL');
  const [busyId, setBusyId] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const page = usePagedResource<BrokerOrder>('orders', `status=${filter}`);
  const orders = page.items;
  const workingCount = orders.filter((o) => o.status === 'Working').length;
  const filledCount = orders.filter((o) => o.status === 'Filled').length;

  const cancelOrder = async (orderId: string) => {
    if (!token || busyId) return;
    setBusyId(orderId);
    setActionMsg('');
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: 'POST',
        headers: authHeaders(token),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Cancel failed (HTTP ${res.status})`);
      setActionMsg(`Cancel accepted · status ${data.status || 'submitted'}`);
      page.refresh();
    } catch (e) {
      setActionMsg(e instanceof Error ? e.message : 'Cancel failed');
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
        <StatCard label="Filled on this page" value={String(filledCount)} note="Executions recorded" valueColor="green" />
        <StatCard label="Matching orders" value={String(page.total)} note="Across all pages" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 p-1 bg-[#1E1D1B] border border-[#3B3936] rounded-xl text-xs">
          {(['ALL', 'Working', 'Filled', 'Cancelled'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                filter === tab ? 'bg-[#D97757] text-[#FAF9F5] shadow-sm' : 'text-[#B5B2A7] hover:text-[#FAF9F5]'
              }`}
            >
              {tab === 'ALL' ? 'All Orders' : tab}
            </button>
          ))}
        </div>
        <p className="text-xs text-[#B5B2A7]">20 per page · filter applied server-side</p>
      </div>

      {page.error && <p role="alert" className="text-[#EE8A7B]">{page.error}</p>}
      {actionMsg && <p className="text-xs text-[#B5B2A7]">{actionMsg}</p>}

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#3B3936] bg-[#1E1D1B] text-[11px] font-semibold text-[#B5B2A7] tracking-wider uppercase">
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Contract</th>
                <th className="py-3 px-4">Side</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Qty</th>
                <th className="py-3 px-4">Price</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Notes</th>
                <th className="py-3 px-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3B3936]/60 text-xs">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-[#2F2D2A]/60 transition-colors">
                  <td className="py-3.5 px-4 font-mono text-[#B5B2A7]">
                    {ord.created_at ? new Date(ord.created_at).toLocaleString() : ord.time || '—'}
                  </td>
                  <td className="py-3.5 px-4 font-mono font-semibold text-[#FAF9F5]">{ord.contract}</td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        String(ord.side).toLowerCase() === 'buy'
                          ? 'bg-[#86C79A]/15 text-[#86C79A]'
                          : 'bg-[#EE8A7B]/15 text-[#EE8A7B]'
                      }`}
                    >
                      {ord.side}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded bg-[#3B3936] text-[#FAF9F5] text-[11px] font-medium">
                      {ord.type || 'Limit'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-mono font-semibold text-[#FAF9F5]">{ord.quantity}</td>
                  <td className="py-3.5 px-4 font-mono text-[#FAF9F5]">{ord.price}</td>
                  <td className="py-3.5 px-4">
                    <StatusChip status={ord.status} />
                  </td>
                  <td className="py-3.5 px-4 text-[#B5B2A7] text-[11px] max-w-xs truncate">
                    {ord.note || 'Broker order'}
                  </td>
                  <td className="py-3.5 px-4">
                    {ord.status === 'Working' ? (
                      <button
                        disabled={busyId === ord.id}
                        onClick={() => void cancelOrder(ord.id)}
                        className="text-[11px] font-semibold text-[#F4A99C] hover:underline disabled:opacity-40"
                      >
                        {busyId === ord.id ? 'Cancelling…' : 'Cancel'}
                      </button>
                    ) : (
                      <span className="text-[#4A4743]">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {!orders.length && (
                <tr>
                  <td colSpan={9} className="p-8 text-[#B5B2A7]">
                    {page.loading ? 'Loading orders…' : `No matching orders for "${filter}".`}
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
