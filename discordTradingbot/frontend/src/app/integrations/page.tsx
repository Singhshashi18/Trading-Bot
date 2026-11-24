'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import DeskModal from '../../components/ui/DeskModal';
import { useAuth } from '../../context/AuthContext';
import { useUiPrefs } from '../../context/UiPrefsContext';
import { authHeaders } from '../../lib/auth';

type Channel = { id: string; enabled: boolean; label: string };

type Integrations = {
  channels: Channel[];
  discord_user_token_configured: boolean;
  discord_bot_token_configured: boolean;
  webull_configured: boolean;
  webull_account_id_masked: string;
  webull_balance: string | null;
  active_broker: string;
  paper_trading: boolean;
  live_trading_enabled: boolean;
  scrape_interval_seconds: number;
  listener_restart_supported: boolean;
};

export default function IntegrationsPage() {
  const { token } = useAuth();
  const { pushToast } = useUiPrefs();
  const [data, setData] = useState<Integrations | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [newId, setNewId] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [removeTarget, setRemoveTarget] = useState<Channel | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/integrations', { headers: authHeaders(token), cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || `Load failed (HTTP ${res.status})`);
      setData(body);
      setChannels(Array.isArray(body.channels) ? body.channels : []);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load integrations');
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveChannels = async (next: Channel[], successTitle: string, successMessage: string) => {
    if (!token) return;
    setBusy(true);
    try {
      const res = await fetch('/api/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify({ channels: next }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || `Save failed (HTTP ${res.status})`);
      setChannels(next);
      await load();
      if (body.restart_required) {
        pushToast('Channel list saved. Restart the desk once so listeners fully match.', 'info', successTitle);
      } else {
        pushToast(successMessage, 'ok', successTitle);
      }
    } catch (e) {
      pushToast(e instanceof Error ? e.message : 'Could not update channels.', 'error', 'Integrations failed');
    } finally {
      setBusy(false);
    }
  };

  const toggleChannel = (id: string) => {
    const next = channels.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c));
    const row = next.find((c) => c.id === id);
    void saveChannels(
      next,
      row?.enabled ? 'Channel enabled' : 'Channel paused',
      row?.enabled
        ? `Listening on ${row.label || row.id}.`
        : `${row?.label || id} will not be polled until turned back on.`
    );
  };

  const addChannel = async (e: FormEvent) => {
    e.preventDefault();
    const id = newId.trim();
    if (!/^\d{5,32}$/.test(id)) {
      pushToast('Use a numeric Discord channel ID (digits only).', 'error', 'Invalid channel');
      return;
    }
    if (channels.some((c) => c.id === id)) {
      pushToast('That channel is already on the list.', 'info', 'Already added');
      return;
    }
    const next = [...channels, { id, enabled: true, label: newLabel.trim() }];
    await saveChannels(next, 'Channel added', `${newLabel.trim() || id} is connected and listening.`);
    setNewId('');
    setNewLabel('');
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    const next = channels.filter((c) => c.id !== removeTarget.id);
    await saveChannels(next, 'Channel removed', `${removeTarget.label || removeTarget.id} was removed from capture.`);
    setRemoveTarget(null);
  };

  const modeLabel = data?.paper_trading ? 'Paper' : 'Live';
  const broker = (data?.active_broker || '—').toUpperCase();
  const enabledCount = channels.filter((c) => c.enabled).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integrations"
        subtitle="Connected Discord channels and Webull account — add, pause, or remove capture sources."
        statusChip={data ? `${enabledCount} channel${enabledCount === 1 ? '' : 's'} live` : 'Loading…'}
      />

      {error && (
        <p role="alert" className="text-xs text-[var(--loss-text)]">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Webull */}
        <section className="relative overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[linear-gradient(160deg,rgba(217,119,87,0.16),transparent_42%),var(--surface)] shadow-[var(--shadow-1)]">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[rgba(217,119,87,0.7)] to-transparent" />
          <div className="p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--accent)] font-semibold">Broker</p>
                <h2 className="mt-1 text-2xl font-display text-[var(--text)]">Webull</h2>
                <p className="text-xs text-[var(--muted)] mt-1">
                  {broker} · {modeLabel}
                  {data?.live_trading_enabled ? ' · live flag on' : ''}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                  data?.webull_configured
                    ? 'bg-[var(--gain-bg)] text-[var(--gain-text)]'
                    : 'bg-[var(--warn-bg)] text-[var(--warn-text)]'
                }`}
              >
                {data?.webull_configured ? 'Connected' : 'Setup needed'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[rgba(0,0,0,0.18)] p-4">
                <p className="text-[11px] text-[var(--muted)]">Account</p>
                <p className="mt-1 font-mono text-sm text-[var(--text)]">
                  {data?.webull_account_id_masked || '—'}
                </p>
              </div>
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[rgba(0,0,0,0.18)] p-4">
                <p className="text-[11px] text-[var(--muted)]">Balance</p>
                <p className="mt-1 font-display text-xl text-[var(--text)] tabular-nums">
                  {data?.webull_balance != null ? `$${Number(data.webull_balance).toLocaleString()}` : '—'}
                </p>
              </div>
            </div>

            <p className="text-[11px] text-[var(--muted)] leading-relaxed">
              Keys stay on the server. Use Settings for paper/live mode. This card reflects the account the desk is
              trading against right now.
            </p>
          </div>
        </section>

        {/* Discord summary */}
        <section className="relative overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[linear-gradient(160deg,rgba(88,101,242,0.14),transparent_40%),var(--surface)] shadow-[var(--shadow-1)]">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[rgba(88,101,242,0.65)] to-transparent" />
          <div className="p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#9aa3ff] font-semibold">Alerts</p>
                <h2 className="mt-1 text-2xl font-display text-[var(--text)]">Discord</h2>
                <p className="text-xs text-[var(--muted)] mt-1">
                  Poll every {data?.scrape_interval_seconds ?? '—'}s ·{' '}
                  {data?.discord_user_token_configured
                    ? 'user token set'
                    : data?.discord_bot_token_configured
                      ? 'bot token set'
                      : 'no token'}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                  enabledCount > 0 && (data?.discord_user_token_configured || data?.discord_bot_token_configured)
                    ? 'bg-[var(--gain-bg)] text-[var(--gain-text)]'
                    : 'bg-[var(--warn-bg)] text-[var(--warn-text)]'
                }`}
              >
                {enabledCount > 0 ? 'Listening' : 'Idle'}
              </span>
            </div>

            <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[rgba(0,0,0,0.18)] p-4">
              <p className="text-[11px] text-[var(--muted)]">Active channels</p>
              <p className="mt-1 font-display text-3xl text-[var(--text)]">{enabledCount}</p>
              <p className="text-[11px] text-[var(--muted)] mt-1">{channels.length} total on file</p>
            </div>
          </div>
        </section>
      </div>

      {/* Channel manager */}
      <section className="panel overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)]">Discord channels</h3>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Toggle off to pause capture without deleting. Add a channel ID from Discord (Copy Channel ID).
            </p>
          </div>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {channels.length === 0 && (
            <p className="px-5 py-8 text-sm text-[var(--muted)]">No channels yet — add one below.</p>
          )}
          {channels.map((channel) => (
            <div
              key={channel.id}
              className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--surface-2)]/40 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text)] truncate">
                  {channel.label || `Channel ${channel.id.slice(-6)}`}
                </p>
                <p className="text-[11px] font-mono text-[var(--muted)] mt-0.5">{channel.id}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => toggleChannel(channel.id)}
                  className={`desk-focus relative h-7 w-12 rounded-full border transition-colors ${
                    channel.enabled
                      ? 'bg-[var(--gain)] border-transparent'
                      : 'bg-[var(--surface-inset)] border-[var(--border-strong)]'
                  }`}
                  aria-pressed={channel.enabled}
                  aria-label={channel.enabled ? 'Disable channel' : 'Enable channel'}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      channel.enabled ? 'left-6' : 'left-0.5'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRemoveTarget(channel)}
                  className="desk-focus px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold border border-[rgba(238,138,123,0.35)] text-[var(--loss-text)] hover:bg-[var(--loss-bg)]"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={addChannel} className="px-5 py-4 border-t border-[var(--border)] bg-[var(--surface-inset)]/40">
          <p className="text-xs font-semibold text-[var(--text)] mb-3">Add channel</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              placeholder="Channel ID"
              className="desk-focus flex-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs font-mono text-[var(--text)]"
            />
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label (optional)"
              className="desk-focus flex-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-xs text-[var(--text)]"
            />
            <button
              type="submit"
              disabled={busy || !newId.trim()}
              className="desk-focus px-4 py-2.5 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--accent)] text-[#1a120e] hover:bg-[var(--accent-hover)] disabled:opacity-40"
            >
              Add channel
            </button>
          </div>
        </form>
      </section>

      {removeTarget && (
        <DeskModal
          title="Remove Discord channel?"
          onClose={() => setRemoveTarget(null)}
          footer={
            <>
              <button
                type="button"
                className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]"
                onClick={() => setRemoveTarget(null)}
              >
                Keep
              </button>
              <button
                type="button"
                disabled={busy}
                className="desk-focus px-3.5 py-2 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--loss)] text-white hover:brightness-110"
                onClick={() => void confirmRemove()}
              >
                Remove channel
              </button>
            </>
          }
        >
          <p className="text-xs text-[var(--muted)] leading-relaxed">
            Stop capturing <span className="font-mono text-[var(--text)]">{removeTarget.id}</span>
            {removeTarget.label ? ` (${removeTarget.label})` : ''}. You can add it again later.
          </p>
        </DeskModal>
      )}
    </div>
  );
}
