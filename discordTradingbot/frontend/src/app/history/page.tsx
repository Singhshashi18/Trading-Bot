'use client';
import { useState, useEffect } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatCard from '../../components/shared/StatCard';
import StatusChip from '../../components/shared/StatusChip';

interface TradeFlowItem {
  time: string;
  rawAlert: string;
  author: string;
  decision: string;
  brokerOrders: string;
  status: string;
  pnl?: string;
  positive?: boolean;
}

const defaultFlow: TradeFlowItem[] = [
  {
    time: '10:47 AM',
    rawAlert: '@Unraveller (Admin) 🔮 in GOOGL 11/6 280C @ 3.30 @everyone',
    author: 'Unraveller',
    decision: 'ENTRY GOOGL 280C 11/06 · Limit $3.30 · SL $2.80 (Risk $5k cap passed)',
    brokerOrders: 'BUY 2x Limit @ $3.30 [Filled] → SELL Stop @ $2.80 [Placed]',
    status: 'Filled',
    pnl: '+$66.00',
    positive: true,
  },
  {
    time: '10:47 AM',
    rawAlert: '@Unraveller (Admin) 🔮 trimming GOOGL @ 10% @everyone',
    author: 'Unraveller',
    decision: 'TRIM GOOGL · Target +10% hit · Move Stop to Breakeven $3.30',
    brokerOrders: 'SELL 1x Limit @ $3.63 [Filled] → STOP Updated @ $3.30',
    status: 'Applied',
    pnl: '+$33.00',
    positive: true,
  },
  {
    time: '10:47 AM',
    rawAlert: '@Unraveller (Admin) 🔮 all out of NVDA @everyone',
    author: 'Unraveller',
    decision: 'ALL_OUT NVDA · Full exit directive · Cancel open stops',
    brokerOrders: 'SELL 1x Market @ $3.40 [Filled] → Stop order #NV-89 cancelled',
    status: 'Filled',
    pnl: '+$30.00',
    positive: true,
  },
  {
    time: '09:41 AM',
    rawAlert: 'Buy SPY 740C 11/07 @ 2.45',
    author: 'Alert Bot',
    decision: 'ENTRY SPY 740C 11/07 · Limit $2.45 · SL $2.08 (15%)',
    brokerOrders: 'BUY 2x Limit @ $2.45 [Filled] → SELL Stop @ $2.08 [Active]',
    status: 'Filled',
    pnl: '+$96.00',
    positive: true,
  },
];

const defaultOrders = [
  { time: '09:41', contract: 'SPY 740C 11/07', side: 'Buy', type: 'Limit', qty: 2, price: '$2.45', status: 'Filled', note: 'Filled at broker' },
  { time: '09:41', contract: 'SPY 740C 11/07', side: 'Sell', type: 'Stop', qty: 2, price: '$2.08', status: 'Working', note: '15% risk stop loss' },
  { time: '09:58', contract: 'NVDA 190P 11/14', side: 'Buy', type: 'Limit', qty: 2, price: '$3.10', status: 'Filled', note: 'Filled at broker' },
  { time: '10:14', contract: 'NVDA 190P 11/14', side: 'Sell', type: 'Limit', qty: 1, price: '$3.72', status: 'Filled', note: '+20% target trim' },
];

interface ServerTrade {
  created_at?: string;
  contract_key?: string;
  side?: string;
  quantity?: number;
  price?: string;
  pnl?: string;
}

export default function TradesAndOrdersPage() {
  const [tab, setTab] = useState<'flow' | 'orders' | 'closed'>('flow');
  const [trades, setTrades] = useState<TradeFlowItem[]>(defaultFlow);

  useEffect(() => {
    fetch('/api/history')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ServerTrade[] | null) => {
        if (Array.isArray(data) && data.length > 0) {
          const mapped: TradeFlowItem[] = data.map((d) => ({
            time: new Date(d.created_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            rawAlert: `Contract: ${d.contract_key || 'Options'}`,
            author: 'Broker Exec',
            decision: `${d.side || 'TRADE'} ${d.quantity || 1}x @ ${d.price || ''}`,
            brokerOrders: `${d.side || 'TRADE'} ${d.quantity || 1}x @ ${d.price || ''}`,
            status: 'Filled',
            pnl: d.pnl ? (Number(d.pnl) >= 0 ? `+$${d.pnl}` : `-$${Math.abs(Number(d.pnl))}`) : undefined,
            positive: Number(d.pnl || 0) >= 0,
          }));
          setTrades(mapped);
        }
      })
      .catch(() => {});
  }, []);

  const exportCSV = () => {
    const csv = 'Time,Author,RawAlert,Decision,BrokerOrders,Status,PnL\n' +
      trades.map((t) => `"${t.time}","${t.author}","${t.rawAlert}","${t.decision}","${t.brokerOrders}","${t.status}","${t.pnl || ''}"`).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trades_orders_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trades & Orders"
        subtitle="End-to-end trade lifecycle: from raw Discord alerts & AI parsing to broker limit/stop orders and realized P&L."
        actions={
          <div className="flex items-center gap-2">
            <div className="flex bg-[#262523] border border-[#3B3936] rounded-xl p-1 text-xs">
              <button onClick={() => setTab('flow')} className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${tab === 'flow' ? 'bg-[#D97757] text-[#1F1E1D]' : 'text-[#B5B2A7] hover:text-[#FAF9F5]'}`}>Trade Flow</button>
              <button onClick={() => setTab('orders')} className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${tab === 'orders' ? 'bg-[#D97757] text-[#1F1E1D]' : 'text-[#B5B2A7] hover:text-[#FAF9F5]'}`}>Broker Orders</button>
            </div>
            <button onClick={exportCSV} className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] bg-transparent text-[#FAF9F5] hover:bg-[#262523]">Export CSV</button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Net P&L today" value="+$412.60" valueColor="text-[#86C79A]" note="100% compliant with daily $1k cap" />
        <StatCard label="Win rate" value="75%" note="6 wins · 2 losses" />
        <StatCard label="Orders executed" value="8" note="4 entries · 2 trims · 2 stops" />
        <StatCard label="Broker sync" value="15s" note="Continuous status verification" />
      </div>

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl overflow-hidden shadow-sm">
        {tab === 'flow' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#3B3936] text-[#B5B2A7] bg-[#2F2D2A]/50">
                  <th className="py-3 px-4 font-medium">Time</th>
                  <th className="py-3 px-4 font-medium">Raw Discord Alert</th>
                  <th className="py-3 px-4 font-medium">Decision & Risk Check</th>
                  <th className="py-3 px-4 font-medium">Broker Order Execution</th>
                  <th className="py-3 px-4 font-medium text-right">Result P&L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3B3936]/60">
                {trades.map((t, i) => (
                  <tr key={i} className="hover:bg-[#2F2D2A]/30 transition-colors">
                    <td className="py-3.5 px-4 text-[#B5B2A7] font-mono whitespace-nowrap">{t.time}</td>
                    <td className="py-3.5 px-4 max-w-xs"><p className="text-xs font-medium text-[#FAF9F5] truncate">{t.rawAlert}</p><p className="text-[10px] text-[#B5B2A7]">by {t.author}</p></td>
                    <td className="py-3.5 px-4 max-w-sm"><p className="text-xs text-[#FAF9F5] leading-relaxed">{t.decision}</p></td>
                    <td className="py-3.5 px-4"><div className="flex items-center gap-2"><StatusChip status={t.status} /><span className="text-xs font-mono text-[#FAF9F5]">{t.brokerOrders}</span></div></td>
                    <td className={`py-3.5 px-4 text-right font-medium font-mono whitespace-nowrap ${t.positive ? 'text-[#86C79A]' : 'text-[#EE8A7B]'}`}>{t.pnl || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#3B3936] text-[#B5B2A7] bg-[#2F2D2A]/50">
                  <th className="py-3 px-4 font-medium">Time</th>
                  <th className="py-3 px-4 font-medium">Contract</th>
                  <th className="py-3 px-4 font-medium">Side</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Qty</th>
                  <th className="py-3 px-4 font-medium">Price</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3B3936]/60">
                {defaultOrders.map((o, i) => (
                  <tr key={i} className="hover:bg-[#2F2D2A]/30 transition-colors">
                    <td className="py-3.5 px-4 text-[#B5B2A7] font-mono">{o.time}</td>
                    <td className="py-3.5 px-4 font-semibold text-[#FAF9F5]">{o.contract}</td>
                    <td className="py-3.5 px-4 text-[#FAF9F5]">{o.side}</td>
                    <td className="py-3.5 px-4 text-[#B5B2A7]">{o.type}</td>
                    <td className="py-3.5 px-4 text-[#FAF9F5] font-mono">{o.qty}</td>
                    <td className="py-3.5 px-4 text-[#FAF9F5] font-mono">{o.price}</td>
                    <td className="py-3.5 px-4"><StatusChip status={o.status} /></td>
                    <td className="py-3.5 px-4 text-[#B5B2A7] text-[11px]">{o.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
