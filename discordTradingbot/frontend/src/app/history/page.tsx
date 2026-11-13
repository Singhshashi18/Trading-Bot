'use client';
import {useState} from 'react';
import PageHeader from '../../components/layout/PageHeader';
import Pagination from '../../components/shared/Pagination';
import OrdersPanel from '../../components/OrdersPanel';
import {usePagedResource} from '../../hooks/usePagedResource';
import {Trade, money} from '../../lib/types';

function TradeHistory() {
  const page = usePagedResource<Trade>('history');
  const exportCSV = () => {
    const quote = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const csv = ['Time,Contract,Side,Quantity,Price,Fee,Net PnL', ...page.items.map(t =>
      [t.created_at, t.contract_key, t.side, t.quantity, t.price, t.fee, t.pnl].map(quote).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    const a = document.createElement('a'); a.href = url; a.download = 'trade-history-current-page.csv'; a.click();
    URL.revokeObjectURL(url);
  };
  return <>
    <div className="flex justify-between text-xs text-[#B5B2A7]"><span>Recorded executions · newest first</span><button disabled={page.loading || !page.items.length} onClick={exportCSV}>Export current page CSV</button></div>
    {page.error && <p role="alert" className="text-[#EE8A7B]">{page.error}</p>}
    <div className="overflow-x-auto rounded-2xl border border-[#3B3936] bg-[#262523]">
      <table className="w-full text-left text-xs tabular-nums">
        <thead><tr className="text-[#B5B2A7] border-b border-[#3B3936]">{['Time', 'Contract', 'Side', 'Qty', 'Price', 'Fee', 'Net P&L'].map(h => <th className="p-4" key={h}>{h}</th>)}</tr></thead>
        <tbody>{page.items.map(t => <tr key={t.id} className="border-b border-[#3B3936]">
          <td className="p-4">{new Date(t.created_at).toLocaleString()}</td><td className="p-4">{t.contract_key}</td>
          <td className="p-4">{t.side}</td><td className="p-4">{t.quantity}</td><td className="p-4">{money(t.price)}</td>
          <td className="p-4">{money(t.fee)}</td><td className={`p-4 ${Number(t.pnl) >= 0 ? 'text-[#86C79A]' : 'text-[#EE8A7B]'}`}>{money(t.pnl)}</td>
        </tr>)}{!page.items.length && <tr><td className="p-8 text-[#B5B2A7]" colSpan={7}>{page.loading ? 'Loading trade history...' : 'No recorded trades.'}</td></tr>}</tbody>
      </table><Pagination {...page} onPage={page.setOffset} onRefresh={page.refresh}/>
    </div>
  </>;
}
export default function HistoryPage() {
  const [tab, setTab] = useState('trades');
  return <div className="space-y-6">
    <PageHeader title="Trades & Orders" subtitle="Recorded trade executions and broker-reported orders. No sample trades."/>
    <div className="flex gap-4 text-sm" role="tablist" aria-label="History view">
      <button role="tab" aria-selected={tab === 'trades'} onClick={() => setTab('trades')}>Trade History</button>
      <button role="tab" aria-selected={tab === 'orders'} onClick={() => setTab('orders')}>Broker Orders</button>
    </div>
    {tab === 'trades' ? <TradeHistory/> : <OrdersPanel embedded/>}
  </div>;
}
