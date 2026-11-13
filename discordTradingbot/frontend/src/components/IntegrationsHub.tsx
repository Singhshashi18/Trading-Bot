'use client';
import { useState, useEffect } from 'react';
import { RadioIcon, CheckCircleIcon, KeyIcon, SlidersIcon } from './Icons';

interface IntegrationsHubProps {
  token: string;
}

export default function IntegrationsHub({ token }: IntegrationsHubProps) {
  const [channelId, setChannelId] = useState('1567139100254019667');
  const [discordToken, setDiscordToken] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [brokerMode, setBrokerMode] = useState<'paper' | 'webull'>('paper');
  const [savedNotice, setSavedNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [showTokens, setShowTokens] = useState(false);

  useEffect(() => {
    async function loadStatus() {
      try {
        const res = await fetch('/api/integrations', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.discord_channel_id) setChannelId(data.discord_channel_id);
          if (data.active_broker) setBrokerMode(data.active_broker);
        }
      } catch {}
    }
    void loadStatus();
  }, [token]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setSavedNotice('');
    try {
      const payload: Record<string, unknown> = {
        discord_channel_id: channelId,
        active_broker: brokerMode,
        paper_trading: brokerMode === 'paper',
      };
      if (discordToken.trim()) payload.discord_user_token = discordToken.trim();
      if (openaiKey.trim()) payload.openai_api_key = openaiKey.trim();

      const res = await fetch('/api/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setSavedNotice('Credentials & execution policy saved successfully!');
        setTimeout(() => setSavedNotice(''), 4000);
      }
    } catch {
      setSavedNotice('Failed to update credentials.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#415A77]/40 mb-6">
          <div>
            <h2 className="text-lg font-bold text-[#F4F1DE] flex items-center gap-2">
              <RadioIcon className="w-5 h-5 text-[#D4C4A8]" />
              Integrations, API Credentials &amp; Automation
            </h2>
            <p className="text-xs text-[#8E9AAF] mt-1">
              Configure your Discord channel watcher, AI parser, and Webull brokerage connection.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#778D7A]/15 border border-[#778D7A]/50 text-[#778D7A] flex items-center gap-1.5">
              <CheckCircleIcon className="w-3.5 h-3.5" /> INGESTION ONLINE
            </span>
          </div>
        </div>

        {savedNotice && (
          <div className="mb-6 p-3 rounded-xl border border-[#778D7A] bg-[#778D7A]/15 text-[#778D7A] text-xs font-bold">
            {savedNotice}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#D4C4A8] flex items-center gap-2">
                  <KeyIcon className="w-4 h-4" /> 1. Discord Alert Channel
                </h3>
                <span className="text-[10px] text-[#778D7A] font-semibold">Active Scraper</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#8E9AAF] mb-1">Target Channel ID</label>
                <input
                  type="text"
                  value={channelId}
                  onChange={(e) => setChannelId(e.target.value)}
                  placeholder="e.g. 1567139100254019667"
                  className="w-full px-3 py-2 rounded-lg bg-[#1B263B] border border-[#415A77]/60 text-[#F4F1DE] font-mono text-xs focus:outline-none focus:border-[#D4C4A8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#8E9AAF] mb-1">Discord Authorization Token</label>
                <input
                  type={showTokens ? 'text' : 'password'}
                  value={discordToken}
                  onChange={(e) => setDiscordToken(e.target.value)}
                  placeholder="Keep blank to retain current token"
                  className="w-full px-3 py-2 rounded-lg bg-[#1B263B] border border-[#415A77]/60 text-[#F4F1DE] font-mono text-xs focus:outline-none focus:border-[#D4C4A8]"
                />
              </div>
            </div>

            <div className="bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#D4C4A8] flex items-center gap-2">
                  <SlidersIcon className="w-4 h-4" /> 2. AI Parsing &amp; Automation
                </h3>
                <span className="text-[10px] text-[#D4C4A8] font-semibold">GPT-4o Ready</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#8E9AAF] mb-1">OpenAI API Key (AI-Assisted Parser)</label>
                <input
                  type={showTokens ? 'text' : 'password'}
                  value={openaiKey}
                  onChange={(e) => setOpenaiKey(e.target.value)}
                  placeholder="sk-... (for parsing custom trader grammar)"
                  className="w-full px-3 py-2 rounded-lg bg-[#1B263B] border border-[#415A77]/60 text-[#F4F1DE] font-mono text-xs focus:outline-none focus:border-[#D4C4A8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#8E9AAF] mb-1">Execution Mode</label>
                <div className="flex gap-4 pt-1">
                  <label className="flex items-center gap-2 text-xs text-[#F4F1DE] cursor-pointer">
                    <input
                      type="radio"
                      name="broker_mode"
                      checked={brokerMode === 'paper'}
                      onChange={() => setBrokerMode('paper')}
                      className="accent-[#D4C4A8]"
                    />
                    Paper Trading (Simulation)
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[#F4F1DE] cursor-pointer">
                    <input
                      type="radio"
                      name="broker_mode"
                      checked={brokerMode === 'webull'}
                      onChange={() => setBrokerMode('webull')}
                      className="accent-[#D4C4A8]"
                    />
                    Webull Official API
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[#415A77]/30">
            <button
              type="button"
              onClick={() => setShowTokens(!showTokens)}
              className="text-xs text-[#8E9AAF] hover:text-[#D4C4A8] transition-colors"
            >
              {showTokens ? 'Hide token characters' : 'Reveal token characters'}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-6 py-2.5 rounded-xl text-xs font-bold bg-[#D4C4A8] hover:bg-[#F4F1DE] text-[#0D1B2A] transition-all shadow-lg disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save & Apply Credentials'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
