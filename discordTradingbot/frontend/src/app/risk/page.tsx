'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';
import IconButton from '../../components/ui/IconButton';
import DeskModal from '../../components/ui/DeskModal';
import { InfoIcon, PencilIcon } from '../../components/Icons';
import { useAuth } from '../../context/AuthContext';
import { useUiPrefs } from '../../context/UiPrefsContext';
import { authHeaders } from '../../lib/auth';
import { lossRemaining, money, signedMoney } from '../../lib/format';
import type { RiskConfig, Status } from '../../lib/types';

type LimitKey = 'max_position' | 'stop_loss' | 'daily_loss_limit' | 'max_positions' | 'daily_profit_target';

type LimitCard = {
  key: LimitKey | 'pnl' | 'profit_targets';
  label: string;
  value: string;
  note: string;
  info: string;
  editable?: boolean;
};

export default function RiskPage() {
  const { token } = useAuth();
  const { pushToast } = useUiPrefs();
  const [config, setConfig] = useState<RiskConfig | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [infoCard, setInfoCard] = useState<LimitCard | null>(null);
  const [editCard, setEditCard] = useState<LimitCard | null>(null);
  const [editValue, setEditValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [safetyInfo, setSafetyInfo] = useState<{ title: string; desc: string } | null>(null);

  const load = async () => {
    if (!token) return;
    try {
      const headers = authHeaders(token);
      const [cfgRes, statusRes] = await Promise.all([
        fetch('/api/config', { headers, cache: 'no-store' }),
        fetch('/api/status', { headers, cache: 'no-store' }),
      ]);
      if (!cfgRes.ok || !statusRes.ok) throw new Error('Unable to load risk state from backend');
      setConfig(await cfgRes.json());
      setStatus(await statusRes.json());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Risk load failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 5000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const maxPosition = Number(config?.max_position ?? 5000);
  const stopLoss = Number(config?.stop_loss ?? 0.15) * 100;
  const dailyLoss = Number(config?.daily_loss_limit ?? 1000);
  const maxPositions = Number(config?.max_positions ?? 4);
  const dailyTarget = Number(config?.daily_profit_target ?? status?.daily_target ?? 1000);
  const dailyPnl = Number(status?.daily_pnl ?? 0);
  const left = lossRemaining(dailyPnl, dailyLoss);
  const state = status?.state || 'UNKNOWN';

  const limits: LimitCard[] = [
    {
      key: 'max_position',
      label: 'Maximum position size',
      value: money(maxPosition),
      note: 'Premium paid per trade (live config)',
      info: 'Caps the max premium dollars the desk will spend on a single new entry after risk checks.',
      editable: true,
    },
    {
      key: 'stop_loss',
      label: 'Stop loss',
      value: `${stopLoss.toFixed(0)}%`,
      note: 'On the option premium',
      info: 'Software stop vs entry premium. Monitored in-process — not always a broker-native stop order.',
      editable: true,
    },
    {
      key: 'profit_targets',
      label: 'Profit targets',
      value: '10–20%',
      note: 'Engine scale-outs (fixed in code today)',
      info: 'Scale-out stages are coded in the risk/execution engine. Edit via Settings for trailing/trim related knobs.',
      editable: false,
    },
    {
      key: 'daily_loss_limit',
      label: 'Daily loss limit',
      value: money(dailyLoss),
      note: `Remaining today ${money(left)}`,
      info: 'When daily P&L hits this loss, new entries are blocked (circuit / pause behavior depending on engine state).',
      editable: true,
    },
    {
      key: 'pnl',
      label: 'Daily P&L now',
      value: signedMoney(dailyPnl),
      note: `Engine state: ${state}`,
      info: 'Live session P&L from the backend status feed. Not editable — it is measured, not configured.',
      editable: false,
    },
    {
      key: 'max_positions',
      label: 'Maximum open positions',
      value: String(maxPositions),
      note: `Open now: ${status?.open_positions ?? 0}`,
      info: 'Hard cap on concurrent open option positions. New alerts are rejected when the book is full.',
      editable: true,
    },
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
      desc: 'Stop is polled in-process — not a broker-native stop order yet.',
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
      desc: 'Order timeout config exists; cancel-after-timeout enforcement may still be partial.',
      active: false,
    },
    {
      title: 'Manual pause and emergency stop',
      desc: 'Available from Cockpit. Emergency stop requires typing LIQUIDATE.',
      active: true,
    },
  ];

  const openEdit = (card: LimitCard) => {
    if (!card.editable) return;
    let raw = '';
    if (card.key === 'max_position') raw = String(maxPosition);
    if (card.key === 'stop_loss') raw = String(stopLoss);
    if (card.key === 'daily_loss_limit') raw = String(dailyLoss);
    if (card.key === 'max_positions') raw = String(maxPositions);
    if (card.key === 'daily_profit_target') raw = String(dailyTarget);
    setEditValue(raw);
    setEditCard(card);
  };

  const saveEdit = async () => {
    if (!editCard || !token || !config) return;
    const n = Number(editValue);
    if (!Number.isFinite(n) || n < 0) {
      pushToast('Enter a valid non-negative number.', 'error', 'Invalid value');
      return;
    }
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        max_position: Number(config.max_position),
        stop_loss: Number(config.stop_loss),
        daily_loss_limit: Number(config.daily_loss_limit),
        max_positions: Number(config.max_positions),
        daily_profit_target: Number(config.daily_profit_target ?? dailyTarget),
        profit_action: config.profit_action,
        trailing_stop: config.trailing_stop,
        trim_fraction: config.trim_fraction,
        order_timeout_seconds: config.order_timeout_seconds,
        block_0dte: config.block_0dte,
        flatten_before_close_et: config.flatten_before_close_et,
      };
      if (editCard.key === 'max_position') body.max_position = n;
      if (editCard.key === 'stop_loss') body.stop_loss = n / 100;
      if (editCard.key === 'daily_loss_limit') body.daily_loss_limit = n;
      if (editCard.key === 'max_positions') body.max_positions = Math.round(n);
      if (editCard.key === 'daily_profit_target') body.daily_profit_target = n;

      const res = await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Save failed (HTTP ${res.status})`);
      pushToast(`${editCard.label} is now ${editValue}.`, 'ok', 'Risk limit updated');
      setEditCard(null);
      await load();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : 'Save failed', 'error', 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Risk and limits"
        subtitle="Guardrails every order passes before it reaches the broker. Values load from the live backend config."
        statusChip={loading ? 'Loading…' : state}
        statusState={state}
        actions={
          <Link
            href="/settings"
            className="desk-focus px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-2)]"
          >
            Open settings
          </Link>
        }
      />

      {error && (
        <p role="alert" className="text-xs text-[var(--loss-text)]">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {limits.map((l) => (
          <div key={l.label} className="panel p-5 relative">
            <div className="flex items-start justify-between gap-2 mb-1">
              <span className="text-xs text-[var(--muted)] font-medium">{l.label}</span>
              <div className="flex items-center gap-1">
                <IconButton label={`Info · ${l.label}`} onClick={() => setInfoCard(l)}>
                  <InfoIcon className="w-3.5 h-3.5" />
                </IconButton>
                {l.editable ? (
                  <IconButton label={`Edit · ${l.label}`} tone="accent" onClick={() => openEdit(l)}>
                    <PencilIcon className="w-3.5 h-3.5" />
                  </IconButton>
                ) : null}
              </div>
            </div>
            <span className="text-3xl font-semibold tabular-nums text-[var(--text)] block mb-2">{l.value}</span>
            <p className="text-xs text-[var(--muted)]">{l.note}</p>
          </div>
        ))}
      </div>

      <div className="panel p-6">
        <h2 className="text-lg font-display font-medium text-[var(--text)] mb-4">Safety checks</h2>
        <div className="divide-y divide-[var(--border)]">
          {safetyChecks.map((sc) => (
            <div key={sc.title} className="py-3.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-xs font-semibold text-[var(--text)]">{sc.title}</h3>
                <p className="text-xs text-[var(--muted)] mt-0.5">{sc.desc}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <IconButton label={`Info · ${sc.title}`} onClick={() => setSafetyInfo({ title: sc.title, desc: sc.desc })}>
                  <InfoIcon className="w-3.5 h-3.5" />
                </IconButton>
                <StatusChip status={sc.active ? (sc.warn ? 'Partial' : 'Active') : 'Pending'} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {infoCard && (
        <DeskModal title={infoCard.label} onClose={() => setInfoCard(null)}>
          <p className="text-xs text-[var(--muted)] mb-3">{infoCard.info}</p>
          <div className="panel-inset p-3 text-xs">
            <p className="text-[var(--text)] font-semibold tabular-nums text-lg mb-1">{infoCard.value}</p>
            <p>{infoCard.note}</p>
          </div>
        </DeskModal>
      )}

      {editCard && (
        <DeskModal
          title={`Edit · ${editCard.label}`}
          onClose={() => setEditCard(null)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setEditCard(null)}
                className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold border border-[var(--border-strong)] text-[var(--text)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveEdit()}
                className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--accent)] text-[#1f1e1d] disabled:opacity-40"
              >
                {busy ? 'Saving…' : 'Save'}
              </button>
            </>
          }
        >
          <p className="text-xs mb-3">{editCard.info}</p>
          <label className="block text-xs text-[var(--text)] mb-1.5">
            {editCard.key === 'stop_loss' ? 'Stop loss %' : editCard.label}
          </label>
          <input
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            inputMode="decimal"
            className="desk-focus w-full px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--surface-inset)] border border-[var(--border-strong)] text-sm text-[var(--text)] tabular-nums"
          />
        </DeskModal>
      )}

      {safetyInfo && (
        <DeskModal title={safetyInfo.title} onClose={() => setSafetyInfo(null)}>
          <p className="text-xs leading-relaxed">{safetyInfo.desc}</p>
        </DeskModal>
      )}
    </div>
  );
}
