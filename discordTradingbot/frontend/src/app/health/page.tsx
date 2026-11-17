'use client';
import { useEffect, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { authHeaders } from '../../lib/auth';

type DeskHealth = {
  state: string;
  database: string;
  active_broker: string;
  paper: boolean;
  live_trading_enabled: boolean;
  open_positions: number;
  pending_orders: number;
  software_stops_only: boolean;
  protection_mode: string;
  webull_configured: boolean;
  openai_configured: boolean;
  discord: {
    channel_id: string | null;
    user_token_configured: boolean;
    bot_token_configured: boolean;
    mode: string;
    compliance_note: string;
  };
  last_audit: { event: string; detail: string; at: string } | null;
  checked_at: string;
};

function Light({ ok, label, note }: { ok: boolean; label: string; note: string }) {
  return (
    <div className="rounded-2xl border border-[#3B3936] bg-[#262523] p-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-sm font-semibold text-[#FAF9F5]">{label}</h3>
        <StatusChip status={ok ? 'Active' : 'Pending'} />
      </div>
      <p className="text-xs text-[#B5B2A7]">{note}</p>
    </div>
  );
}

export default function HealthPage() {
  const { token } = useAuth();
  const [health, setHealth] = useState<DeskHealth | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = () =>
      fetch('/api/health/desk', { headers: authHeaders(token), cache: 'no-store' })
        .then(async (r) => {
          if (!r.ok) throw new Error(`Health failed (HTTP ${r.status})`);
          return r.json();
        })
        .then((d) => active && (setHealth(d), setError('')))
        .catch((e) => active && setError(e instanceof Error ? e.message : 'Health load failed'));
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
        title="Desk health"
        subtitle="Separate lights for Discord, broker, database, protection mode, and last audit."
        statusChip={health?.state || 'Loading…'}
      />
      {error && (
        <p role="alert" className="text-xs text-[#EE8A7B]">
          {error}
        </p>
      )}
      {health && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Light
              ok={health.discord.mode !== 'none'}
              label="Discord capture"
              note={`Mode ${health.discord.mode} · channel ${health.discord.channel_id || 'not set'}`}
            />
            <Light
              ok={health.webull_configured || health.active_broker === 'paper'}
              label="Broker"
              note={`${health.active_broker.toUpperCase()} · ${health.paper ? 'paper/sandbox' : 'live path'} · pending ${health.pending_orders}`}
            />
            <Light ok label="Database" note={health.database} />
            <Light
              ok={!health.software_stops_only}
              label="Stop protection"
              note={`${health.protection_mode} · software-only=${health.software_stops_only}`}
            />
            <Light ok={health.openai_configured} label="OpenAI parser" note={health.openai_configured ? 'Key configured' : 'Regex-only until key set'} />
            <Light
              ok={health.live_trading_enabled}
              label="Live trading flag"
              note={health.live_trading_enabled ? 'LIVE_TRADING_ENABLED true' : 'Live entries disabled in env'}
            />
          </div>
          <div className="rounded-2xl border border-[#E8C98A]/35 bg-[#3A3220]/50 p-4 text-xs text-[#E8C98A]">
            {health.discord.compliance_note}
          </div>
          <div className="rounded-2xl border border-[#3B3936] bg-[#262523] p-4 text-xs text-[#B5B2A7]">
            <p className="text-[#FAF9F5] font-semibold mb-1">Last audit</p>
            {health.last_audit ? (
              <p>
                {health.last_audit.event}: {health.last_audit.detail}
                <span className="block font-mono mt-1">{new Date(health.last_audit.at).toLocaleString()}</span>
              </p>
            ) : (
              <p>No audit events yet.</p>
            )}
            <p className="mt-2">Open positions: {health.open_positions}</p>
          </div>
        </>
      )}
    </div>
  );
}
