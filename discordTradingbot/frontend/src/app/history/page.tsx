'use client';
import PageHeader from '../../components/layout/PageHeader';
import StatCard from '../../components/shared/StatCard';

interface ClosedTrade {
  date: string;
  contract: string;
  entry: string;
  exit: string;
  fees: string;
  pnl: string;
  positive: boolean;
}

const defaultTrades: ClosedTrade[] = [
  { date: 'Nov 3', contract: 'AMD 165C 11/07', entry: '$1.80', exit: '$2.16', fees: '$2.60', pnl: '+$69.40', positive: true },
  { date: 'Nov 3', contract: 'QQQ 620P 11/05', entry: '$2.20', exit: '$1.87', fees: '$2.60', pnl: '-$68.60', positive: false },
  { date: 'Nov 2', contract: 'SPY 738C 11/03', entry: '$3.05', exit: '$3.66', fees: '$2.60', pnl: '+$119.40', positive: true },
  { date: 'Nov 2', contract: 'AAPL 275C 11/07', entry: '$2.40', exit: '$2.04', fees: '$1.30', pnl: '-$73.30', positive: false },
  { date: 'Oct 30', contract: 'NVDA 195C 11/07', entry: '$4.10', exit: '$4.92', fees: '$2.60', pnl: '+$161.40', positive: true },
];

export default function HistoryPage() {
  const handleExportCSV = () => {
    const headers = 'Date,Contract,Entry,Exit,Fees,NetPnL\n';
    const rows = defaultTrades.map((t) => `${t.date},${t.contract},${t.entry},${t.exit},${t.fees},${t.pnl}`).join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trades_history_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trade history"
        subtitle="Closed trades with profit and loss, plus a basic performance summary. Sample data shown."
        actions={
          <button
            onClick={handleExportCSV}
            className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] bg-transparent text-[#FAF9F5] hover:bg-[#262523] transition-colors"
          >
            Export CSV
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Net P&L this week" value="+$1,184.20" valueColor="text-[#86C79A]" note="Across 11 closed trades" />
        <StatCard label="Win rate" value="64%" note="7 wins · 4 losses" />
        <StatCard label="Average win / loss" value="$212 / $118" note="Profit factor 1.80" />
        <StatCard label="Trades closed" value="11" note="Zero unhedged overnight" />
      </div>

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#3B3936] text-[#B5B2A7] bg-[#2F2D2A]/40">
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Contract</th>
                <th className="py-3 px-4 font-medium">Entry</th>
                <th className="py-3 px-4 font-medium">Exit</th>
                <th className="py-3 px-4 font-medium">Fees</th>
                <th className="py-3 px-4 font-medium text-right">Net P&L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3B3936]/60">
              {defaultTrades.map((t, idx) => (
                <tr key={idx} className="hover:bg-[#2F2D2A]/30 transition-colors">
                  <td className="py-3.5 px-4 text-[#B5B2A7]">{t.date}</td>
                  <td className="py-3.5 px-4 font-semibold text-[#FAF9F5]">{t.contract}</td>
                  <td className="py-3.5 px-4 text-[#FAF9F5] font-mono">{t.entry}</td>
                  <td className="py-3.5 px-4 text-[#FAF9F5] font-mono">{t.exit}</td>
                  <td className="py-3.5 px-4 text-[#B5B2A7] font-mono">{t.fees}</td>
                  <td className={`py-3.5 px-4 text-right font-medium font-mono ${t.positive ? 'text-[#86C79A]' : 'text-[#EE8A7B]'}`}>
                    {t.pnl}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

