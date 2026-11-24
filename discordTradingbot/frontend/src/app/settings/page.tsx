'use client';
import { FormEvent, useEffect, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import { useAuth } from '../../context/AuthContext';
import { useUiPrefs } from '../../context/UiPrefsContext';
import { authHeaders } from '../../lib/auth';
import type { RiskConfig, Status } from '../../lib/types';

type HistoryItem = { event: string; time: string };

export default function SettingsPage() {
  const { token } = useAuth();
  const { pushToast } = useUiPrefs();
  const [mode, setMode] = useState<'paper' | 'live'>('paper');
  const [liveConfirmModal, setLiveConfirmModal] = useState(false);
  const [confirmInput, setConfirmInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [status, setStatus] = useState<Status | null>(null);

  const [form, setForm] = useState({
    maxPosition: 5000,
    stopLoss: 15,
    dailyLoss: 1000,
    maxPositions: 4,
    dailyProfit: 1000,
    profitAction: 'notify' as 'notify' | 'pause',
    trailingStop: 0,
    trimFraction: 50,
    orderTimeout: 300,
    block0dte: false,
    flattenEt: '',
  });

  const notify = (msg: string, isError = false, title?: string) => {
    if (isError) {
      setError(msg);
      pushToast(msg, 'error', title || 'Settings error');
    } else {
      setError('');
      pushToast(msg, 'ok', title || 'Settings updated');
    }
  };

  const pushHistory = (event: string) => {
    setHistory((prev) => [{ event, time: new Date().toLocaleString() }, ...prev].slice(0, 12));
  };

  const load = async () => {
    if (!token) return;
    const headers = authHeaders(token);
    const [cfgRes, statusRes, intRes] = await Promise.all([
      fetch('/api/config', { headers, cache: 'no-store' }),
      fetch('/api/status', { headers, cache: 'no-store' }),
      fetch('/api/integrations', { headers, cache: 'no-store' }),
    ]);
    if (!cfgRes.ok) throw new Error('Unable to load risk config');
    const cfg = (await cfgRes.json()) as RiskConfig;
    setForm({
      maxPosition: Number(cfg.max_position),
      stopLoss: Number(cfg.stop_loss) * 100,
      dailyLoss: Number(cfg.daily_loss_limit),
      maxPositions: Number(cfg.max_positions),
      dailyProfit: Number(cfg.daily_profit_target ?? 1000),
      profitAction: (cfg.profit_action as 'notify' | 'pause') || 'notify',
      trailingStop: Number(cfg.trailing_stop ?? 0) * 100,
      trimFraction: Number(cfg.trim_fraction ?? 0.5) * 100,
      orderTimeout: Number(cfg.order_timeout_seconds ?? 300),
      block0dte: Boolean(cfg.block_0dte),
      flattenEt: cfg.flatten_before_close_et || '',
    });
    if (statusRes.ok) setStatus(await statusRes.json());
    if (intRes.ok) {
      const integ = await intRes.json();
      setMode(integ.paper_trading ? 'paper' : 'live');
    }
  };

  useEffect(() => {
    void load().catch((e) => notify(e instanceof Error ? e.message : 'Settings load failed', true));
  }, [token]);

  const saveLimits = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = {
        max_position: form.maxPosition,
        stop_loss: form.stopLoss / 100,
        daily_loss_limit: form.dailyLoss,
        max_positions: form.maxPositions,
        daily_profit_target: form.dailyProfit,
        profit_action: form.profitAction,
        trailing_stop: form.trailingStop / 100,
        trim_fraction: form.trimFraction / 100,
        order_timeout_seconds: form.orderTimeout,
        block_0dte: form.block0dte,
        flatten_before_close_et: form.flattenEt.trim(),
      };
      const res = await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Save failed (HTTP ${res.status})`);
      pushHistory(
        `Limits saved · max ${form.maxPosition} · stop ${form.stopLoss}% · daily loss ${form.dailyLoss} · positions ${form.maxPositions}`
      );
      notify('Risk limits are saved on the running desk.', false, 'Limits saved');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed', true, 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  const applyMode = async (target: 'paper' | 'live') => {
    setBusy(true);
    try {
      const res = await fetch('/api/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify({
          paper_trading: target === 'paper',
          active_broker: target === 'paper' ? undefined : 'webull',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Mode update failed (HTTP ${res.status})`);
      setMode(target);
      setLiveConfirmModal(false);
      setConfirmInput('');
      pushHistory(target === 'paper' ? 'Requested paper / sandbox mode' : 'Requested live trading flags');
      notify(
        target === 'paper'
          ? 'Paper/sandbox flags updated. Restart may be required for the broker path.'
          : 'Live flags updated. Restart may be required; LIVE_TRADING_ENABLED must also be true in server env.',
        false,
        target === 'paper' ? 'Switched toward paper' : 'Switched toward live'
      );
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Mode update failed', true, 'Mode change failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Trading mode and risk limits. Saves call the live backend — no fake local-only success."
        statusChip={status ? `${status.state} · ${status.paper ? 'Paper' : 'Live'}` : 'Loading…'}
      />

      {error && (
        <div role="alert" className="p-3 rounded-xl border border-[#EE8A7B]/40 bg-[#3A2220] text-[#F4A99C] text-xs">
          {error}
        </div>
      )}

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-serif font-medium text-[#FAF9F5]">Trading mode</h2>
          <p className="text-xs text-[#B5B2A7] mt-0.5">
            Paper keeps Webull sandbox / simulator paths. Live requires client API keys and LIVE_TRADING_ENABLED.
          </p>
        </div>
        <div className="flex items-center gap-1.5 p-1 bg-[#1F1E1D] border border-[#3B3936] rounded-xl">
          <button
            disabled={busy}
            onClick={() => void applyMode('paper')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-50 ${
              mode === 'paper' ? 'bg-[#D97757] text-[#1F1E1D]' : 'text-[#B5B2A7] hover:text-[#FAF9F5]'
            }`}
          >
            Paper
          </button>
          <button
            disabled={busy}
            onClick={() => {
              setConfirmInput('');
              setLiveConfirmModal(true);
            }}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-50 ${
              mode === 'live' ? 'bg-[#EE8A7B] text-[#1F1E1D]' : 'text-[#B5B2A7] hover:text-[#FAF9F5]'
            }`}
          >
            Live
          </button>
        </div>
      </div>

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
        <h2 className="text-base font-serif font-medium text-[#FAF9F5] mb-4">Limits</h2>
        <form onSubmit={(e) => void saveLimits(e)} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Maximum position size ($)</label>
              <input
                type="number"
                max={5000}
                min={1}
                value={form.maxPosition}
                onChange={(e) => setForm({ ...form, maxPosition: Number(e.target.value) })}
                className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Stop loss (%)</label>
              <input
                type="number"
                max={15}
                min={0.1}
                step={0.5}
                value={form.stopLoss}
                onChange={(e) => setForm({ ...form, stopLoss: Number(e.target.value) })}
                className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Daily loss limit ($)</label>
              <input
                type="number"
                max={1000}
                min={1}
                value={form.dailyLoss}
                onChange={(e) => setForm({ ...form, dailyLoss: Number(e.target.value) })}
                className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Maximum open positions</label>
              <input
                type="number"
                max={4}
                min={1}
                value={form.maxPositions}
                onChange={(e) => setForm({ ...form, maxPositions: Number(e.target.value) })}
                className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Daily profit target ($)</label>
              <input type="number" min={1} max={5000} value={form.dailyProfit} onChange={(e) => setForm({ ...form, dailyProfit: Number(e.target.value) })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Profit target action</label>
              <select value={form.profitAction} onChange={(e) => setForm({ ...form, profitAction: e.target.value as 'notify' | 'pause' })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5]">
                <option value="notify">Notify only</option>
                <option value="pause">Pause new entries</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Trailing stop (%)</label>
              <input type="number" min={0} max={15} step={0.5} value={form.trailingStop} onChange={(e) => setForm({ ...form, trailingStop: Number(e.target.value) })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">First trim size (%)</label>
              <input type="number" min={1} max={100} value={form.trimFraction} onChange={(e) => setForm({ ...form, trimFraction: Number(e.target.value) })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Unfilled order timeout (sec)</label>
              <input type="number" min={30} max={3600} value={form.orderTimeout} onChange={(e) => setForm({ ...form, orderTimeout: Number(e.target.value) })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">Flatten before close (ET HH:MM)</label>
              <input value={form.flattenEt} placeholder="15:55 or blank" onChange={(e) => setForm({ ...form, flattenEt: e.target.value })} className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-xs text-[#FAF9F5] font-mono" />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#FAF9F5] pt-6">
              <input type="checkbox" checked={form.block0dte} onChange={(e) => setForm({ ...form, block0dte: e.target.checked })} />
              Block 0DTE new entries
            </label>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#D97757] text-[#1F1E1D] disabled:opacity-50"
            >
              Save to backend
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void load().then(() => notify('Reloaded from backend.'))}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] text-[#FAF9F5] disabled:opacity-50"
            >
              Reload
            </button>
          </div>
        </form>
      </div>

      <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-6 shadow-sm">
        <h2 className="text-base font-serif font-medium text-[#FAF9F5] mb-4">Change history (this browser session)</h2>
        <div className="divide-y divide-[#3B3936]/60 text-xs">
          {history.map((h, i) => (
            <div key={`${h.time}-${i}`} className="py-3 flex justify-between items-center gap-4">
              <span className="text-[#FAF9F5]">{h.event}</span>
              <span className="text-[#B5B2A7] font-mono shrink-0">{h.time}</span>
            </div>
          ))}
          {!history.length && <p className="text-[#B5B2A7] py-2">No changes saved in this session yet.</p>}
        </div>
      </div>

      {liveConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#262523] border border-[#EE8A7B]/40 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-serif font-medium text-[#EE8A7B] mb-2">Switch to Live Trading?</h3>
            <p className="text-xs text-[#B5B2A7] mb-4 leading-relaxed">
              This updates in-memory broker flags only. Real capital still requires live Webull keys and
              LIVE_TRADING_ENABLED=true. Type LIVE to continue.
            </p>
            <input
              type="text"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder="LIVE"
              className="w-full px-3 py-2 rounded-xl bg-[#1F1E1D] border border-[#EE8A7B]/40 text-xs text-[#FAF9F5] font-mono mb-4"
            />
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setLiveConfirmModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#4A4743] text-[#FAF9F5]"
              >
                Cancel
              </button>
              <button
                disabled={busy || confirmInput.trim().toUpperCase() !== 'LIVE'}
                onClick={() => void applyMode('live')}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#EE8A7B] text-[#1F1E1D] disabled:opacity-40"
              >
                Confirm Live Mode
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
