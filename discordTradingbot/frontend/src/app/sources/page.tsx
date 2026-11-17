'use client';
import { useEffect, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { authHeaders } from '../../lib/auth';

type Health = {
  discord: {
    channel_id: string | null;
    mode: string;
    user_token_configured: boolean;
    bot_token_configured: boolean;
    compliance_note: string;
  };
  active_broker: string;
  paper: boolean;
  webull_configured: boolean;
  state: string;
};

export default function SourcesPage() {
  const { token } = useAuth();
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    fetch('/api/health/desk', { headers: authHeaders(token), cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error(`Health failed (HTTP ${r.status})`);
        return r.json();
      })
      .then(setHealth)
      .catch((e) => setError(e instanceof Error ? e.message : 'Load failed'));
  }, [token]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alert sources"
        subtitle="Live connection status for Discord capture and broker — no hardcoded channel IDs."
        statusChip={health?.state || 'Loading…'}
      />
      {error && (
        <p role="alert" className="text-xs text-[#EE8A7B]">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[#FAF9F5]">Discord capture</h3>
            <StatusChip status={health?.discord.mode !== 'none' ? 'Connected' : 'Not set up'} />
          </div>
          <p className="text-xs text-[#B5B2A7] mb-2">Mode: {health?.discord.mode || '—'}</p>
          <p className="text-xs font-mono text-[#FAF9F5]">Channel: {health?.discord.channel_id || 'not configured'}</p>
          <p className="text-[11px] text-[#B5B2A7] mt-2">
            User token: {health?.discord.user_token_configured ? 'set' : 'no'} · Bot token:{' '}
            {health?.discord.bot_token_configured ? 'set' : 'no'}
          </p>
        </div>
        <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[#FAF9F5]">Broker</h3>
            <StatusChip status={health?.webull_configured || health?.active_broker === 'paper' ? 'Connected' : 'Not set up'} />
          </div>
          <p className="text-xs text-[#B5B2A7]">
            {health?.active_broker?.toUpperCase() || '—'} · {health?.paper ? 'Paper / sandbox path' : 'Live path'}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E8C98A]/35 bg-[#3A3220]/50 p-4 text-xs text-[#E8C98A] space-y-2">
        <p className="font-semibold">Compliance note</p>
        <p>{health?.discord.compliance_note || 'Prefer official Discord bot or client-operated bridge.'}</p>
        <p>
          Capture options: (1) server bot with admin invite, (2) announcement follow into your server, (3) ChatExporter /
          bridge import for replay. Personal user-token scrape works for non-admin rooms but risks Discord ToS.
        </p>
      </div>
    </div>
  );
}
