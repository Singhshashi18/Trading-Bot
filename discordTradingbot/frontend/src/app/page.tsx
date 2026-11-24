'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '../components/layout/PageHeader';
import StatCard from '../components/shared/StatCard';
import StatusChip from '../components/shared/StatusChip';
import DeskCommandStrip from '../components/DeskCommandStrip';
import SessionWaterline from '../components/SessionWaterline';
import EmptyState from '../components/ui/EmptyState';
import { StatCardSkeleton, TableSkeleton } from '../components/ui/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useUiPrefs } from '../context/UiPrefsContext';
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
  const { pushToast } = useUiPrefs();
  const [status, setStatus] = useState<Status | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [emergencyModal, setEmergencyModal] = useState(false);
  const [liquidateConfirm, setLiquidateConfirm] = useState('');
  const [syncedAt, setSyncedAt] = useState<Date | null>(null);
  const [tick, setTick] = useState(0);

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
      setSyncedAt(new Date());
      setTick((t) => t + 1);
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
      if (next) {
        pushToast('New Discord entries are blocked. Open positions stay managed.', 'info', 'Bot paused');
      } else {
        pushToast('Bot will place entries when risk checks pass.', 'ok', 'Bot resumed');
      }
      await refresh();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : 'Could not change pause state.', 'error', 'Pause failed');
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
      pushToast('Emergency stop is on. New entries are locked until you restart after review.', 'error', 'Emergency stop');
      await refresh();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : 'Emergency stop did not complete.', 'error', 'Stop failed');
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
  const maxPositions = 4;
  const startEquity = equity - dailyPnl;
  const modeLabel = status?.paper ? 'Paper' : 'Live';
  const syncedAgo = syncedAt ? Math.max(0, Math.round((Date.now() - syncedAt.getTime()) / 1000)) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cockpit"
        subtitle="Live control surface — numbers come from the running backend."
        statusChip={loading && !status ? 'Loading…' : `${status?.state || 'UNKNOWN'} · ${modeLabel}`}
        statusState={status?.state}
      />

      <DeskCommandStrip
        status={status}
        loading={loading}
        busy={busy}
        syncedAgoSec={syncedAgo}
        onPauseToggle={() => void togglePause()}
        onEmergency={() => {
          setLiquidateConfirm('');
          setEmergencyModal(true);
        }}
      />

      {error && (
        <div role="alert" className="p-3.5 rounded-[var(--radius-sm)] border border-[rgba(238,138,123,0.4)] bg-[var(--loss-bg)] text-[var(--loss-text)] text-xs">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {loading && !status ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              label="Account equity"
              value={status ? money(equity) : '—'}
              tickKey={`eq-${tick}`}
              progressPercent={status ? Math.min(100, Math.max(8, (equity / Math.max(startEquity, 1)) * 50)) : 0}
              note={`Cash available ${status ? money(balance) : '—'}`}
            />
            <StatCard
              label="Net P&L today"
              value={status ? signedMoney(dailyPnl) : '—'}
              tickKey={`pnl-${tick}`}
              valueColor={dailyPnl >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'}
              progressPercent={status ? Math.min(100, Math.max(0, (Math.abs(dailyPnl) / Math.max(dailyTarget, 1)) * 100)) : 0}
              progressColor={dailyPnl >= 0 ? 'bg-[var(--gain)]' : 'bg-[var(--loss)]'}
              note={`Target ${money(dailyTarget)}`}
            />
            <StatCard
              label="Loss limit left"
              value={status ? money(lossLeft) : '—'}
              tickKey={`loss-${tick}`}
              progressPercent={status ? Math.min(100, (lossLeft / Math.max(lossLimit, 1)) * 100) : 0}
              progressColor="bg-[var(--border-strong)]"
              note={`Halt new entries at −${money(lossLimit)}`}
            />
            <StatCard
              label="Open positions"
              value={`${openCount} / ${maxPositions}`}
              tickKey={`pos-${tick}`}
              progressPercent={(openCount / maxPositions) * 100}
              note="Risk cap strictly enforced"
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <div className="lg:col-span-2">
          <SessionWaterline
            equity={equity}
            startEquity={startEquity}
            dailyTarget={dailyTarget}
            dailyLossLimit={lossLimit}
            loading={loading && !status}
          />
        </div>

        <div className="panel p-5 sm:p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-display font-medium text-[var(--text)]">Recent alerts</h2>
            <Link href="/alerts" className="text-xs font-semibold text-[var(--accent)] hover:underline">
              View all
            </Link>
          </div>
          {loading && !alerts.length ? (
            <TableSkeleton rows={4} />
          ) : alerts.length ? (
            <div className="divide-y divide-[var(--border)]">
              {alerts.map((a) => {
                const reason = explainAlertReason(a.note || '', a.status);
                const detail = shouldHighlightReason(a.status || '')
                  ? `Why: ${reason.title}`
                  : a.note || a.understood_as || '—';
                return (
                  <div key={a.id} className="py-2.5 flex items-center justify-between gap-2" style={{ paddingTop: 'var(--row-pad-y)', paddingBottom: 'var(--row-pad-y)' }}>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--text)] truncate">{a.raw_text || 'Alert'}</p>
                      <p className="text-[11px] text-[var(--muted)] truncate">{detail}</p>
                    </div>
                    <StatusChip status={a.status || 'Queued'} />
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="No alerts yet"
              body="When Discord messages land, they show up here with parse and risk outcomes."
              actionHref="/alerts"
              actionLabel="Open alert blotter"
            />
          )}
        </div>
      </div>

      <div className="panel p-5 sm:p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-display font-medium text-[var(--text)]">Open positions</h2>
          <Link href="/positions" className="text-xs font-semibold text-[var(--accent)] hover:underline">
            Manage
          </Link>
        </div>
        {loading && !positions.length ? (
          <TableSkeleton rows={3} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                  <th className="py-2 font-medium">Contract</th>
                  <th className="py-2 font-medium">Qty</th>
                  <th className="py-2 font-medium">Avg / Mark</th>
                  <th className="py-2 font-medium">Stop</th>
                  <th className="py-2 font-medium text-right">Open P&L</th>
                </tr>
              </thead>
              <tbody>
                {positions.map((p) => {
                  const pnl = Number(p.unrealized_pnl);
                  return (
                    <tr key={p.key} className="border-b border-[var(--border)]/60">
                      <td className="py-3 font-medium text-[var(--text)]" style={{ paddingTop: 'var(--row-pad-y)', paddingBottom: 'var(--row-pad-y)' }}>
                        {contractLabel(p.contract)}
                      </td>
                      <td className="py-3 text-[var(--muted)] tabular-nums">{p.quantity}</td>
                      <td className="py-3 text-[var(--muted)] tabular-money">
                        {money(p.average_price)} / {money(p.mark)}
                      </td>
                      <td className="py-3 text-[var(--muted)] tabular-money">{money(p.stop_price)}</td>
                      <td className={`py-3 text-right font-medium tabular-money ${pnl >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'}`}>
                        {signedMoney(pnl)}
                      </td>
                    </tr>
                  );
                })}
                {!positions.length && (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState
                        title="Flat book"
                        body="No open positions right now. Entries appear here when risk checks pass."
                        actionHref="/risk"
                        actionLabel="Review risk limits"
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {emergencyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="panel-elevated border border-[rgba(238,138,123,0.4)] p-6 max-w-sm w-full">
            <h3 className="text-lg font-display font-medium text-[var(--text)] mb-2">Emergency stop</h3>
            <p className="text-xs text-[var(--muted)] mb-4 leading-relaxed">
              Cancels working orders, liquidates open positions where possible, and latches the bot against new entries.
              Type <span className="font-mono text-[var(--loss-text)]">LIQUIDATE</span> to confirm.
            </p>
            <input
              value={liquidateConfirm}
              onChange={(e) => setLiquidateConfirm(e.target.value)}
              placeholder="LIQUIDATE"
              className="desk-focus w-full px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--surface-inset)] border border-[rgba(238,138,123,0.4)] text-xs text-[var(--text)] font-mono mb-4"
            />
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setEmergencyModal(false)}
                className="desk-focus px-4 py-2 rounded-[var(--radius-sm)] text-xs font-semibold border border-[var(--border-strong)] text-[var(--text)]"
              >
                Cancel
              </button>
              <button
                disabled={busy || liquidateConfirm.trim().toUpperCase() !== 'LIQUIDATE'}
                onClick={() => void triggerHalt()}
                className="desk-focus px-4 py-2 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--loss-bg)] border border-[rgba(138,74,65,0.8)] text-[var(--loss-text)] disabled:opacity-40"
              >
                Halt now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
