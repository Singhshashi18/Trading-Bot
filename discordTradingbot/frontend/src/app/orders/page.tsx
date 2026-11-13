'use client';
import { useState, useEffect } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatCard from '../../components/shared/StatCard';
import StatusChip from '../../components/shared/StatusChip';

interface BrokerOrder {
  id: string;
  time: string;
  contract: string;
  side: 'Buy' | 'Sell';
  type: 'Limit' | 'Stop' | 'Market';
  quantity: number;
  price: string;
  status: 'Working' | 'Filled' | 'Cancelled' | 'Rejected';
  note?: string;
}

const mockOrders: BrokerOrder[] = [
  { id: 'ORD-101', time: '09:41', contract: 'SPY 740C 11/07', side: 'Buy', type: 'Limit', quantity: 2, price: '$2.45', status: 'Filled', note: 'Initial alert entry filled' },
  { id: 'ORD-102', time: '09:41', contract: 'SPY 740C 11/07', side: 'Sell', type: 'Stop', quantity: 2, price: '$2.08', status: 'Working', note: '15% safety stop-loss' },
  { id: 'ORD-103', time: '09:58', contract: 'NVDA 190P 11/14', side: 'Buy', type: 'Limit', quantity: 2, price: '$3.10', status: 'Filled', note: 'HoneyDrip alert entry' },
  { id: 'ORD-104', time: '10:14', contract: 'NVDA 190P 11/14', side: 'Sell', type: 'Limit', quantity: 1, price: '$3.72', status: 'Filled', note: 'Stage 1 +20% profit trim' },
  { id: 'ORD-105', time: '10:47', contract: 'GOOGL 280C 11/06', side: 'Buy', type: 'Limit', quantity: 2, price: '$3.30', status: 'Working', note: 'Pending broker route' },
];

export default function OrdersPage() {
  const [filter, setFilter] = useState<'ALL' | 'Working' | 'Filled' | 'Cancelled'>('ALL');
  const [orders, setOrders] = useState<BrokerOrder[]>(mockOrders);

  useEffect(() => {
    fetch('/api/orders')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: BrokerOrder[] | null) => {
        if (Array.isArray(data) && data.length > 0) {
          setOrders(data);
        }
      })
      .catch(() => {});
  }, []);

  const filtered = orders.filter((o) => filter === 'ALL' || o.status.toLowerCase() === filter.toLowerCase());
  const workingCount = orders.filter((o) => o.status === 'Working').length;
  const filledCount = orders.filter((o) => o.status === 'Filled').length;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6 animate-fade-in">
      <PageHeader
        title="Broker Orders"
        subtitle="Live working limit & stop orders placed with broker"
        statusChip="Webull / Schwab Direct"
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard label="Working Orders" value={String(workingCount)} note="Active limits & stops at broker" />
        <StatCard label="Filled Today" value={String(filledCount)} note="Executions recorded" valueColor="green" />
        <StatCard label="Order Routing" value="Direct DMA" note="Zero-touch automated limit orders" />
      </div>

      <div className="flex items-center justify-between gap-4">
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
        <p className="text-xs text-[#B5B2A7]">Live order audit stream</p>
      </div>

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
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3B3936]/60 text-xs">
              {filtered.map((ord, idx) => (
                <tr key={ord.id || idx} className="hover:bg-[#2F2D2A]/60 transition-colors">
                  <td className="py-3.5 px-4 font-mono text-[#B5B2A7]">{ord.time}</td>
                  <td className="py-3.5 px-4 font-mono font-semibold text-[#FAF9F5]">{ord.contract}</td>
                  <td className="py-3.5 px-4">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${ord.side === 'Buy' ? 'bg-[#86C79A]/15 text-[#86C79A]' : 'bg-[#EE8A7B]/15 text-[#EE8A7B]'}`}>
                      {ord.side}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded bg-[#3B3936] text-[#FAF9F5] text-[11px] font-medium">
                      {ord.type}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-mono font-semibold text-[#FAF9F5]">{ord.quantity}</td>
                  <td className="py-3.5 px-4 font-mono text-[#FAF9F5]">{ord.price}</td>
                  <td className="py-3.5 px-4">
                    <StatusChip status={ord.status} />
                  </td>
                  <td className="py-3.5 px-4 text-[#B5B2A7] text-[11px] max-w-xs truncate">{ord.note || 'Broker order'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
