'use client';
import { useState } from 'react';
import { money, type RiskConfig, type Status } from '../lib/types';
import { ShieldIcon, SlidersIcon, CheckCircleIcon, KeyIcon, TerminalIcon } from './Icons';

export default function RiskEngineView({
  status,
  config,
  onOpenSettings,
}: {
  status: Status | null;
  config: RiskConfig | null;
  onOpenSettings: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const pnl = Number(status?.daily_pnl || 0);
  const isLossTripped = pnl <= -Number(config?.daily_loss_limit || 1000);

  const envSnippet = `# Webull OpenAPI Integration Configuration
ACTIVE_BROKER=webull
WEBULL_APP_KEY=your_app_key_from_developer_webull
WEBULL_APP_SECRET=your_app_secret_from_developer_webull
WEBULL_ACCOUNT_ID=your_account_id
WEBULL_PAPER_TRADING=true
WEBULL_SIGNATURE_ALGORITHM=HMAC-SHA256`;

  const copySnippet = () => {
    void navigator.clipboard.writeText(envSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#1B263B] border border-[#415A77]/40 rounded-2xl overflow-hidden shadow-lg">
        <div className="px-6 py-4 border-b border-[#415A77]/40 bg-[#1B263B]/90 flex justify-between items-center gap-3">
          <div className="flex items-center gap-2">
            <ShieldIcon className="w-4 h-4 text-[#D4C4A8]" />
            <h2 className="text-sm font-bold text-[#F4F1DE] tracking-tight">Risk Engine &amp; Hard Protection Invariants</h2>
          </div>
          <button
            onClick={onOpenSettings}
            className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#D4C4A8] hover:bg-[#F4F1DE] text-[#0D1B2A] transition-all flex items-center gap-1.5 shadow-md"
          >
            <SlidersIcon className="w-3.5 h-3.5" /> Configure Risk
          </button>
        </div>

        <div className="p-6">
          <p className="text-sm text-[#8E9AAF] mb-6 leading-relaxed">
            Risk rules are enforced deterministically at the engine level before orders reach the broker adapter.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl p-4 shadow-md">
              <p className="text-[10px] font-bold text-[#8E9AAF] uppercase tracking-wider mb-1">CAPITAL ALLOCATION</p>
              <strong className="text-xl font-bold font-mono text-[#F4F1DE] block">$25,000.00</strong>
              <small className="text-xs text-[#8E9AAF] mt-1 block">Starting trading balance</small>
            </div>

            <div className="bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl p-4 shadow-md">
              <p className="text-[10px] font-bold text-[#8E9AAF] uppercase tracking-wider mb-1">MAX POSITION CAP</p>
              <strong className="text-xl font-bold font-mono text-[#D4C4A8] block">
                {config ? money(config.max_position) : '$5,000.00'}
              </strong>
              <small className="text-xs text-[#8E9AAF] mt-1 block">Hard per-trade ceiling</small>
            </div>

            <div className="bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl p-4 shadow-md">
              <p className="text-[10px] font-bold text-[#8E9AAF] uppercase tracking-wider mb-1">PROTECTIVE STOP</p>
              <strong className="text-xl font-bold font-mono text-[#FB7185] block">
                {config ? `${(Number(config.stop_loss) * 100).toFixed(0)}%` : '15%'}
              </strong>
              <small className="text-xs text-[#8E9AAF] mt-1 block">Applied immediately on fill</small>
            </div>

            <div className="bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl p-4 shadow-md">
              <p className="text-[10px] font-bold text-[#8E9AAF] uppercase tracking-wider mb-1">DAILY LOSS LIMIT</p>
              <strong className={`text-xl font-bold font-mono block ${isLossTripped ? 'text-[#E63946]' : 'text-[#D4C4A8]'}`}>
                −{config ? money(config.daily_loss_limit) : '$1,000.00'}
              </strong>
              <small className={`text-xs mt-1 block ${isLossTripped ? 'text-[#FB7185] font-bold' : 'text-[#8E9AAF]'}`}>
                {isLossTripped ? 'CIRCUIT BREAKER ACTIVE' : 'Halts entries on breach'}
              </small>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl p-5 shadow-md">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircleIcon className="w-4 h-4 text-[#778D7A]" />
                <strong className="text-sm text-[#F4F1DE]">Two-Stage Profit Ratchet</strong>
              </div>
              <ul className="text-xs text-[#F4F1DE] space-y-2 pl-4 list-disc leading-relaxed">
                <li><b>Stage 1 (+10% Gain):</b> Trims 50% of contracts and moves protective stop to breakeven (entry price).</li>
                <li><b>Stage 2 (+20% Gain):</b> Exits remaining contracts, booking round-trip profit.</li>
              </ul>
            </div>

            <div className="bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl p-5 shadow-md">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircleIcon className="w-4 h-4 text-[#D4C4A8]" />
                <strong className="text-sm text-[#F4F1DE]">Pluggable Broker Adapters</strong>
              </div>
              <ul className="text-xs text-[#F4F1DE] space-y-2 pl-4 list-disc leading-relaxed">
                <li><b>Paper Broker ({status?.paper ? 'ACTIVE' : 'READY'}):</b> Quote-driven simulator with slippage.</li>
                <li><b>Webull Open API:</b> Primary production broker with official HMAC-SHA256 signer.</li>
                <li><b>Charles Schwab:</b> Secondary OAuth broker with automatic PKCE verification.</li>
              </ul>
            </div>
          </div>

          {/* Webull Developer Card */}
          <div className="bg-[#0D1B2A] border border-[#415A77]/40 rounded-xl p-5 shadow-md">
            <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <KeyIcon className="w-4 h-4 text-[#D4C4A8]" />
                <strong className="text-sm text-[#F4F1DE]">Webull OpenAPI Developer Integration</strong>
              </div>
              <button
                type="button"
                onClick={copySnippet}
                className="px-3 py-1 rounded text-xs font-semibold bg-[#415A77]/20 hover:bg-[#415A77] text-[#F4F1DE] border border-[#415A77]/50 transition-colors flex items-center gap-1.5"
              >
                {copied ? <><CheckCircleIcon className="w-3.5 h-3.5 text-[#778D7A]" /> Copied!</> : <><TerminalIcon className="w-3.5 h-3.5 text-[#D4C4A8]" /> Copy .env Config</>}
              </button>
            </div>

            <ol className="text-xs text-[#F4F1DE] space-y-1.5 pl-4 list-decimal mb-4">
              <li>Log in to <b className="text-[#D4C4A8]">developer.webull.com</b> with your Webull brokerage account.</li>
              <li>Click <b>Create App</b> and select <b>Paper Trading (Simulation)</b> under trading scope.</li>
              <li>Copy your <code>App Key</code>, <code>App Secret</code>, and <code>Account ID</code> into <code>.env</code>.</li>
              <li>Run the diagnostic test: <code className="text-[#D4C4A8]">python scripts/verify_webull.py</code>.</li>
            </ol>

            <pre className="p-4 bg-[#1B263B] border border-[#415A77]/40 rounded-xl font-mono text-xs text-[#D4C4A8] overflow-x-auto leading-relaxed">
              {envSnippet}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
