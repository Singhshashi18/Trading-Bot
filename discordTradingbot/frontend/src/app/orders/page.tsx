'use client';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';

interface OrderItem {
  time: string;
  contract: string;
  side: 'Buy' | 'Sell';
  type: 'Limit' | 'Stop';
  qty: string;
  price: string;
  status: 'Filled' | 'Working' | 'Rejected' | 'Blocked';
  reason: string;
}

const defaultOrders: OrderItem[] = [
  { time: '09:41', contract: 'SPY 740C 11/07', side: 'Buy', type: 'Limit', qty: '2', price: '$2.45 max', status: 'Filled', reason: 'Filled at $2.40' },
  { time: '09:41', contract: 'SPY 740C 11/07', side: 'Sell', type: 'Stop', qty: '2', price: '$2.04', status: 'Working', reason: 'Protective stop, -15%' },
  { time: '09:58', contract: 'NVDA 190P 11/14', side: 'Buy', type: 'Limit', qty: '2', price: '$3.15 max', status: 'Filled', reason: 'Filled at $3.10' },
  { time: '10:12', contract: 'NVDA 190P 11/14', side: 'Sell', type: 'Limit', qty: '1', price: '$3.72', status: 'Filled', reason: 'Trim at +20%' },
  { time: '11:05', contract: 'TSLA 450C 11/14', side: 'Buy', type: 'Limit', qty: '-', price: '-', status: 'Rejected', reason: 'Contract not on live chain' },
  { time: '11:18', contract: 'SPY 740C 11/07', side: 'Buy', type: 'Limit', qty: '-', price: '-', status: 'Blocked', reason: 'Duplicate of the 09:41 alert' },
];

export default function OrdersPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        subtitle="Every order sent to the broker, with its status and the reason when one is rejected. Sample data shown."
      />

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#3B3936] text-[#B5B2A7] bg-[#2F2D2A]/40">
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
              {defaultOrders.map((o, idx) => (
                <tr key={idx} className="hover:bg-[#2F2D2A]/30 transition-colors">
                  <td className="py-3.5 px-4 text-[#B5B2A7] font-mono">{o.time}</td>
                  <td className="py-3.5 px-4 font-semibold text-[#FAF9F5]">{o.contract}</td>
                  <td className="py-3.5 px-4 text-[#FAF9F5]">{o.side}</td>
                  <td className="py-3.5 px-4 text-[#B5B2A7]">{o.type}</td>
                  <td className="py-3.5 px-4 text-[#FAF9F5]">{o.qty}</td>
                  <td className="py-3.5 px-4 text-[#FAF9F5] font-mono">{o.price}</td>
                  <td className="py-3.5 px-4">
                    <StatusChip status={o.status} />
                  </td>
                  <td className="py-3.5 px-4 text-[#B5B2A7]">{o.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

