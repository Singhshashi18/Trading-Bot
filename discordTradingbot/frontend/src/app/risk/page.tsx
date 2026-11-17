'use client';
import { useEffect, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { authHeaders } from '../../lib/auth';
import { lossRemaining, money, signedMoney } from '../../lib/format';
import type { RiskConfig, Status } from '../../lib/types';

export default function RiskPage() {
  const { token } = useAuth();
  const [config, setConfig] = useState<RiskConfig | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      try {
        const headers = authHeaders(token);
        const [cfgRes, statusRes] = await Promise.all([
          fetch('/api/config', { headers, cache: 'no-store' }),
          fetch('/api/status', { headers, cache: 'no-store' }),
        ]);
        if (!cfgRes.ok || !statusRes.ok) throw new Error('Unable to load risk state from backend');
        if (!active) return;
        setConfig(await cfgRes.json());
        setStatus(await statusRes.json());
        setError('');
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Risk load failed');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const id = setInterval(() => void load(), 5000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [token]);

  const maxPosition = Number(config?.max_position ?? 5000);
  const stopLoss = Number(config?.stop_loss ?? 0.15) * 100;
  const dailyLoss = Number(config?.daily_loss_limit ?? 1000);
  const maxPositions = Number(config?.max_positions ?? 4);
  const dailyPnl = Number(status?.daily_pnl ?? 0);
  const left = lossRemaining(dailyPnl, dailyLoss);
  const state = status?.state || 'UNKNOWN';

  const limits = [
    { label: 'Maximum position size', value: money(maxPosition), note: 'Premium paid per trade (live config)' },
    { label: 'Stop loss', value: `${stopLoss.toFixed(0)}%`, note: 'On the option premium' },
    { label: 'Profit targets', value: '10–20%', note: 'Engine scale-outs (fixed in code today)' },
    { label: 'Daily loss limit', value: money(dailyLoss), note: `Remaining today ${money(left)}` },
    { label: 'Daily P&L now', value: signedMoney(dailyPnl), note: `Engine state: ${state}` },
    { label: 'Maximum open positions', value: String(maxPositions), note: `Open now: ${status?.open_positions ?? 0}` },
  ];

  const safetyChecks = [
    {
      title: 'Duplicate order prevention',
      desc: 'Each Discord alert digest is processed once in the durable inbox.',
      active: true,
    },
    {
      title: 'Live option chain validation',
      desc: 'Parsed contracts must validate against broker quotes before entry.',
      active: true,
    },
    {
      title: 'Software stop monitoring',
      desc: '15% stop is polled in-process — not a broker-native stop order yet.',
      active: true,
      warn: true,
    },
    {
      title: 'Broker position sync',
      desc: 'Local books reconcile against broker positions on a timer.',
      active: true,
    },
    {
      title: 'Unfilled order timeout',
      desc: 'Claimed on older UI copy — cancel-after-timeout is not fully enforced yet.',
      active: false,
    },
    {
      title: 'Manual pause and emergency stop',
      desc: 'Available from Cockpit. Emergency stop requires typing LIQUIDATE.',
      active: true,
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Risk and limits"
        subtitle="Guardrails every order passes before it reaches the broker. Values load from the live backend config."
        statusChip={loading ? 'Loading…' : state}
      />

      {error && (
        <p role="alert" className="text-xs text-[#EE8A7B]">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {limits.map((l) => (
          <div key={l.label} className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5 shadow-sm">
            <span className="text-xs text-[#B5B2A7] font-medium block mb-1">{l.label}</span>
            <span className="text-3xl font-serif font-normal text-[#FAF9F5] block mb-2">{l.value}</span>
            <p className="text-xs text-[#B5B2A7]">{l.note}</p>
          </div>
        ))}
      </div>

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
        <h2 className="text-lg font-serif font-medium text-[#FAF9F5] mb-4">Safety checks</h2>
        <div className="divide-y divide-[#3B3936]/60">
          {safetyChecks.map((sc) => (
            <div key={sc.title} className="py-3.5 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-xs font-semibold text-[#FAF9F5]">{sc.title}</h3>
                <p className="text-xs text-[#B5B2A7] mt-0.5">{sc.desc}</p>
              </div>
              <StatusChip status={sc.active ? (sc.warn ? 'Partial' : 'Active') : 'Pending'} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
