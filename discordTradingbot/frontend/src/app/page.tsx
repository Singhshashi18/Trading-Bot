'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '../components/layout/PageHeader';
import StatCard from '../components/shared/StatCard';
import StatusChip from '../components/shared/StatusChip';
import { useAuth } from '../context/AuthContext';
import { authHeaders } from '../lib/auth';
import { explainAlertReason, shouldHighlightReason } from '../lib/alertReason';
import { contractLabel, lossRemaining, money, signedMoney } from '../lib/format';
import type { Position, Status } from '../lib/types';

type AlertRow = {
  id: string;
  raw_text?: string;
  understood_as?: string;
  note?: string;
  status?: string;
};

export default function CockpitPage() {
  const { token } = useAuth();
  const [status, setStatus] = useState<Status | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [emergencyModal, setEmergencyModal] = useState(false);
  const [liquidateConfirm, setLiquidateConfirm] = useState('');

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const headers = authHeaders(token);
      const [statusRes, posRes, alertRes] = await Promise.all([
        fetch('/api/status', { headers, cache: 'no-store' }),
        fetch('/api/positions', { headers, cache: 'no-store' }),
        fetch('/api/pages/alerts?limit=5&offset=0', { headers, cache: 'no-store' }),
      ]);
      if (!statusRes.ok) throw new Error(`Status failed (HTTP ${statusRes.status})`);
      const nextStatus = (await statusRes.json()) as Status;
      setStatus(nextStatus);
      setPositions(posRes.ok ? await posRes.json() : []);
      if (alertRes.ok) {
        const page = await alertRes.json();
        setAlerts(Array.isArray(page.items) ? page.items : []);
      } else {
        setAlerts([]);
      }
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load cockpit');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 5000);
    return () => clearInterval(id);
  }, [refresh]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const paused =
    status?.state === 'PAUSED' ||
    status?.state === 'PAUSED_CIRCUIT_BREAKER' ||
    status?.state === 'EMERGENCY_STOP';

  const togglePause = async () => {
    if (!status || busy || status.state === 'EMERGENCY_STOP' || status.state === 'PAUSED_CIRCUIT_BREAKER') return;
    const next = status.state === 'RUNNING';
    setBusy(true);
    try {
      const res = await fetch('/api/control/pause', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify({ paused: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Pause failed (HTTP ${res.status})`);
      notify(next ? 'Automatic entries paused.' : 'Automatic entries resumed.');
      await refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Pause control failed');
    } finally {
      setBusy(false);
    }
  };

  const triggerHalt = async () => {
    if (liquidateConfirm.trim().toUpperCase() !== 'LIQUIDATE') return;
    setBusy(true);
    try {
      const res = await fetch('/api/control/kill-switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify({ confirm: 'LIQUIDATE' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Kill switch failed (HTTP ${res.status})`);
      setEmergencyModal(false);
      setLiquidateConfirm('');
      notify('Emergency stop accepted by backend.');
      await refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Emergency stop failed');
    } finally {
      setBusy(false);
    }
  };

  const equity = Number(status?.equity ?? 0);
  const balance = Number(status?.balance ?? 0);
  const dailyPnl = Number(status?.daily_pnl ?? 0);
  const lossLeft = lossRemaining(status?.daily_pnl ?? 0, status?.daily_loss_limit ?? 1000);
  const lossLimit = Number(status?.daily_loss_limit ?? 1000);
  const dailyTarget = Number(status?.daily_target ?? 1000);
  const openCount = status?.open_positions ?? 0;
  const startEquity = equity - dailyPnl;
  const modeLabel = status?.paper ? 'Paper' : 'Live';
  const brokerLabel = status?.active_broker ? status.active_broker.toUpperCase() : '—';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cockpit"
        subtitle="Live automated trading control center. Numbers come from the running backend."
        statusChip={
          loading && !status
            ? 'Loading…'
            : `${status?.state || 'UNKNOWN'} · ${modeLabel}`
        }
        actions={
          <div className="flex items-center gap-3">
            <button
              disabled={busy || !status || status.state === 'EMERGENCY_STOP' || status.state === 'PAUSED_CIRCUIT_BREAKER'}
              onClick={() => void togglePause()}
              className={`flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm disabled:opacity-50 ${
                !paused
                  ? 'bg-[#86C79A]/20 text-[#86C79A] border border-[#86C79A]/50 hover:bg-[#86C79A]/30'
                  : 'bg-[#EE8A7B]/20 text-[#EE8A7B] border border-[#EE8A7B]/50 hover:bg-[#EE8A7B]/30'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${!paused ? 'bg-[#86C79A] animate-pulse' : 'bg-[#EE8A7B]'}`} />
              <span>{!paused ? 'AUTOMATION: ON' : 'AUTOMATION: OFF'}</span>
            </button>
            <button
              onClick={() => {
                setLiquidateConfirm('');
                setEmergencyModal(true);
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#3A2220] border border-[#8A4A41] text-[#F4A99C] hover:bg-[#4D2926]"
            >
              Emergency stop
            </button>
          </div>
        }
      />

      {toast && (
        <div className="p-3.5 rounded-xl border border-[#86C79A] bg-[#243A2C] text-[#9AD6AC] text-xs font-semibold shadow-md">
          {toast}
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-xl border border-[#EE8A7B]/40 bg-[#3A2220] text-[#F4A99C] text-xs">
          {error}
        </div>
      )}

      <div
        className={`p-4 rounded-2xl border transition-all flex flex-wrap items-center justify-between gap-4 ${
          !paused ? 'bg-[#1D2B22]/70 border-[#86C79A]/40' : 'bg-[#2B1D1D]/70 border-[#EE8A7B]/40'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-3.5 h-3.5 rounded-full shrink-0 ${
              !paused ? 'bg-[#86C79A] animate-pulse' : 'bg-[#EE8A7B]'
            }`}
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-[#FAF9F5]">Autonomous Trading Master Control</h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  !paused ? 'bg-[#86C79A]/20 text-[#86C79A]' : 'bg-[#EE8A7B]/20 text-[#EE8A7B]'
                }`}
              >
                {status?.state || 'LOADING'}
              </span>
            </div>
            <p className="text-xs text-[#B5B2A7] mt-0.5">
              Broker {brokerLabel} · {modeLabel} mode
              {!paused
                ? ' · New entries allowed when risk checks pass.'
                : ' · New entries blocked until you resume (or latch clears).'}
            </p>
          </div>
        </div>
        <button
          disabled={busy || !status || status.state === 'EMERGENCY_STOP' || status.state === 'PAUSED_CIRCUIT_BREAKER'}
          onClick={() => void togglePause()}
          className={`flex items-center gap-3 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md disabled:opacity-50 ${
            !paused ? 'bg-[#86C79A] text-[#122016] hover:bg-[#9AD6AC]' : 'bg-[#3B3936] text-[#FAF9F5] hover:bg-[#4A4743]'
          }`}
        >
          <span>{!paused ? 'PAUSE BOT' : 'START BOT'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Account equity"
          value={status ? money(equity) : '—'}
          progressPercent={status ? Math.min(100, Math.max(8, (equity / Math.max(startEquity, 1)) * 50)) : 0}
          note={`Cash available ${status ? money(balance) : '—'}`}
        />
        <StatCard
          label="Net P&L today"
          value={status ? signedMoney(dailyPnl) : '—'}
          valueColor={dailyPnl >= 0 ? 'text-[#86C79A]' : 'text-[#EE8A7B]'}
          progressPercent={status ? Math.min(100, Math.max(0, (Math.abs(dailyPnl) / Math.max(dailyTarget, 1)) * 100)) : 0}
          progressColor={dailyPnl >= 0 ? 'bg-[#86C79A]' : 'bg-[#EE8A7B]'}
          note={`Target ${money(dailyTarget)}`}
        />
        <StatCard
          label="Loss limit left"
          value={status ? money(lossLeft) : '—'}
          progressPercent={status ? Math.min(100, (lossLeft / Math.max(lossLimit, 1)) * 100) : 0}
          progressColor="bg-[#4A4743]"
          note={`Halt new entries at -${money(lossLimit)}`}
        />
        <StatCard
          label="Open positions"
          value={`${openCount} / 4`}
          progressPercent={openCount * 25}
          note="Risk cap strictly enforced"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-serif font-medium text-[#FAF9F5]">Session levels</h2>
            <span className="text-xs text-[#B5B2A7]">Live equity vs start / target / halt</span>
          </div>
          <div className="space-y-3 text-xs">
            {[
              { label: `Target +${money(dailyTarget)}`, value: money(startEquity + dailyTarget), tone: 'text-[#86C79A]', border: 'border-[#86C79A]/40' },
              { label: 'Current equity', value: status ? money(equity) : '—', tone: 'text-[#D97757]', border: 'border-[#D97757]/50' },
              { label: 'Session start (approx)', value: status ? money(startEquity) : '—', tone: 'text-[#B5B2A7]', border: 'border-[#4A4743]' },
              { label: `Halt at -${money(lossLimit)}`, value: money(startEquity - lossLimit), tone: 'text-[#EE8A7B]', border: 'border-[#EE8A7B]/40' },
            ].map((row) => (
              <div key={row.label} className={`border-b border-dashed ${row.border} flex justify-between pb-2`}>
                <span className={row.tone}>{row.label}</span>
                <span className={`font-mono ${row.tone}`}>{row.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-serif font-medium text-[#FAF9F5]">Recent alerts</h2>
            <Link href="/alerts" className="text-xs font-semibold text-[#D97757] hover:underline">
              View all
            </Link>
          </div>
          <div className="divide-y divide-[#3B3936]/60">
            {alerts.map((a) => {
              const reason = explainAlertReason(a.note || '', a.status);
              const detail = shouldHighlightReason(a.status || '')
                ? `Why: ${reason.title}`
                : a.note || a.understood_as || '—';
              return (
              <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#FAF9F5] truncate">{a.raw_text || 'Alert'}</p>
                  <p className="text-[11px] text-[#B5B2A7] truncate">{detail}</p>
                </div>
                <StatusChip status={a.status || 'Queued'} />
              </div>
            );})}
            {!alerts.length && (
              <p className="text-xs text-[#B5B2A7] py-6 text-center">
                {loading ? 'Loading alerts…' : 'No alerts captured yet.'}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-serif font-medium text-[#FAF9F5]">Open positions</h2>
          <Link href="/positions" className="text-xs font-semibold text-[#D97757] hover:underline">
            Manage
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#3B3936] text-[#B5B2A7]">
                <th className="py-2 font-medium">Contract</th>
                <th className="py-2 font-medium">Qty</th>
                <th className="py-2 font-medium">Avg / Mark</th>
                <th className="py-2 font-medium">Stop</th>
                <th className="py-2 font-medium text-right">Open P&L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3B3936]/60">
              {positions.map((p) => {
                const pnl = Number(p.unrealized_pnl);
                return (
                  <tr key={p.key}>
                    <td className="py-3 font-medium text-[#FAF9F5]">{contractLabel(p.contract)}</td>
                    <td className="py-3 text-[#B5B2A7]">{p.quantity}</td>
                    <td className="py-3 text-[#B5B2A7]">
                      {money(p.average_price)} / {money(p.mark)}
                    </td>
                    <td className="py-3 text-[#B5B2A7]">{money(p.stop_price)}</td>
                    <td className={`py-3 text-right font-medium ${pnl >= 0 ? 'text-[#86C79A]' : 'text-[#EE8A7B]'}`}>
                      {signedMoney(pnl)}
                    </td>
                  </tr>
                );
              })}
              {!positions.length && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#B5B2A7]">
                    {loading ? 'Loading positions…' : 'No open positions.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {emergencyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-[#262523] border border-[#EE8A7B]/40 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-serif font-medium text-[#FAF9F5] mb-2">Emergency Stop</h3>
            <p className="text-xs text-[#B5B2A7] mb-4 leading-relaxed">
              Cancels working orders, liquidates open positions where possible, and latches the bot against new entries.
              Type <span className="font-mono text-[#F4A99C]">LIQUIDATE</span> to confirm.
            </p>
            <input
              value={liquidateConfirm}
              onChange={(e) => setLiquidateConfirm(e.target.value)}
              placeholder="LIQUIDATE"
              className="w-full px-3 py-2 rounded-xl bg-[#1F1E1D] border border-[#EE8A7B]/40 text-xs text-[#FAF9F5] font-mono mb-4"
            />
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setEmergencyModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] text-[#FAF9F5]"
              >
                Cancel
              </button>
              <button
                disabled={busy || liquidateConfirm.trim().toUpperCase() !== 'LIQUIDATE'}
                onClick={() => void triggerHalt()}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#3A2220] border border-[#8A4A41] text-[#F4A99C] disabled:opacity-40"
              >
                Halt Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
