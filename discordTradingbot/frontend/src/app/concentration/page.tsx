'use client';
import { useEffect, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import { useAuth } from '../../context/AuthContext';
import { authHeaders } from '../../lib/auth';
import { money } from '../../lib/format';

type Row = {
  symbol: string;
  positions: number;
  contracts: number;
  mark_premium: number;
  unrealized_pnl: number;
  pct_of_book: number;
};

export default function ConcentrationPage() {
  const { token } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [meta, setMeta] = useState({ total: 0, beta: 0, betaPct: 0, note: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = () =>
      fetch('/api/portfolio/concentration', { headers: authHeaders(token), cache: 'no-store' })
        .then(async (r) => {
          if (!r.ok) throw new Error(`Concentration failed (HTTP ${r.status})`);
          return r.json();
        })
        .then((d) => {
          if (!active) return;
          setRows(d.symbols || []);
          setMeta({
            total: d.total_mark_premium || 0,
            beta: d.index_beta_premium || 0,
            betaPct: d.index_beta_pct || 0,
            note: d.note || '',
          });
          setError('');
        })
        .catch((e) => active && setError(e instanceof Error ? e.message : 'Load failed'));
    void load();
    const id = setInterval(() => void load(), 5000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [token]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Concentration"
        subtitle="Per-symbol premium at risk and index-beta basket (SPY/QQQ/IWM/DIA)."
      />
      {error && (
        <p role="alert" className="text-xs text-[#EE8A7B]">
          {error}
        </p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#3B3936] bg-[#262523] p-4">
          <p className="text-xs text-[#B5B2A7]">Total mark premium</p>
          <p className="text-2xl font-serif text-[#FAF9F5]">{money(meta.total)}</p>
        </div>
        <div className="rounded-2xl border border-[#3B3936] bg-[#262523] p-4">
          <p className="text-xs text-[#B5B2A7]">Index-beta premium</p>
          <p className="text-2xl font-serif text-[#FAF9F5]">{money(meta.beta)}</p>
        </div>
        <div className="rounded-2xl border border-[#3B3936] bg-[#262523] p-4">
          <p className="text-xs text-[#B5B2A7]">Index-beta share</p>
          <p className="text-2xl font-serif text-[#FAF9F5]">{meta.betaPct.toFixed(1)}%</p>
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl border border-[#3B3936] bg-[#262523]">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#3B3936] text-[#B5B2A7]">
              {['Symbol', 'Positions', 'Contracts', 'Mark premium', 'Unrealized', '% of book'].map((h) => (
                <th key={h} className="p-4">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.symbol} className="border-b border-[#3B3936]">
                <td className="p-4 font-semibold text-[#FAF9F5]">{r.symbol}</td>
                <td className="p-4">{r.positions}</td>
                <td className="p-4">{r.contracts}</td>
                <td className="p-4">{money(r.mark_premium)}</td>
                <td className={`p-4 ${r.unrealized_pnl >= 0 ? 'text-[#86C79A]' : 'text-[#EE8A7B]'}`}>
                  {money(r.unrealized_pnl)}
                </td>
                <td className="p-4">{r.pct_of_book}%</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={6} className="p-8 text-[#B5B2A7]">
                  No open positions — concentration is empty.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-[#B5B2A7]">{meta.note}</p>
    </div>
  );
}
