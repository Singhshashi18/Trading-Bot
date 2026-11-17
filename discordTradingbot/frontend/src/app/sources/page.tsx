'use client';

import { useEffect, useState } from 'react';
import PageHeader from '../../components/layout/PageHeader';
import StatusChip from '../../components/shared/StatusChip';
import IconButton from '../../components/ui/IconButton';
import DeskModal from '../../components/ui/DeskModal';
import { InfoIcon } from '../../components/Icons';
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
  const [infoKey, setInfoKey] = useState<'discord' | 'broker' | 'compliance' | null>(null);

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

  const infoCopy = {
    discord: {
      title: 'Discord capture',
      body:
        health?.discord.compliance_note ||
        'Prefer an official Discord bot or a client-operated bridge. User-token scrape can work for non-admin rooms but risks Discord ToS.',
    },
    broker: {
      title: 'Broker connection',
      body: `Active path: ${(health?.active_broker || '—').toUpperCase()} in ${
        health?.paper ? 'paper/sandbox' : 'live'
      } mode. Webull credentials must be present in server env for live. Paper uses the local simulator when configured.`,
    },
    compliance: {
      title: 'Compliance note',
      body: `Capture options: (1) server bot with admin invite, (2) announcement follow into your server, (3) ChatExporter / bridge import for replay. ${
        health?.discord.compliance_note || ''
      }`,
    },
  } as const;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alert sources"
        subtitle="Live connection status for Discord capture and broker — no hardcoded channel IDs."
        statusChip={health?.state || 'Loading…'}
        statusState={health?.state}
      />
      {error && (
        <p role="alert" className="text-xs text-[var(--loss-text)]">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="panel p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[var(--text)]">Discord capture</h3>
            <div className="flex items-center gap-1.5">
              <IconButton label="Discord info" onClick={() => setInfoKey('discord')}>
                <InfoIcon className="w-3.5 h-3.5" />
              </IconButton>
              <StatusChip status={health?.discord.mode !== 'none' ? 'Connected' : 'Not set up'} />
            </div>
          </div>
          <p className="text-xs text-[var(--muted)] mb-2">Mode: {health?.discord.mode || '—'}</p>
          <p className="text-xs font-mono text-[var(--text)]">
            Channel: {health?.discord.channel_id || 'not configured'}
          </p>
          <p className="text-[11px] text-[var(--muted)] mt-2">
            User token: {health?.discord.user_token_configured ? 'set' : 'no'} · Bot token:{' '}
            {health?.discord.bot_token_configured ? 'set' : 'no'}
          </p>
        </div>
        <div className="panel p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[var(--text)]">Broker</h3>
            <div className="flex items-center gap-1.5">
              <IconButton label="Broker info" onClick={() => setInfoKey('broker')}>
                <InfoIcon className="w-3.5 h-3.5" />
              </IconButton>
              <StatusChip
                status={health?.webull_configured || health?.active_broker === 'paper' ? 'Connected' : 'Not set up'}
              />
            </div>
          </div>
          <p className="text-xs text-[var(--muted)]">
            {health?.active_broker?.toUpperCase() || '—'} · {health?.paper ? 'Paper / sandbox path' : 'Live path'}
          </p>
        </div>
      </div>

      <div className="rounded-[var(--radius)] border border-[rgba(232,201,138,0.35)] bg-[var(--warn-bg)] p-4 text-xs text-[var(--warn-text)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">Compliance note</p>
          <IconButton label="Compliance details" onClick={() => setInfoKey('compliance')}>
            <InfoIcon className="w-3.5 h-3.5" />
          </IconButton>
        </div>
        <p>{health?.discord.compliance_note || 'Prefer official Discord bot or client-operated bridge.'}</p>
      </div>

      {infoKey && (
        <DeskModal title={infoCopy[infoKey].title} onClose={() => setInfoKey(null)}>
          <p className="text-xs leading-relaxed whitespace-pre-wrap">{infoCopy[infoKey].body}</p>
        </DeskModal>
      )}
    </div>
  );
}
