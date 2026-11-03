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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div className="panel">
        <div className="panel-heading">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldIcon className="w-4 h-4 cyan" />
            <h2>Deterministic Risk Engine &amp; Hard Protection Invariants</h2>
          </div>
          <button className="primary" onClick={onOpenSettings} style={{ fontSize: '12px', minHeight: '32px' }}>
            <SlidersIcon className="w-3 h-3" /> Configure Risk
          </button>
        </div>
        <div style={{ padding: '24px' }}>
          <p className="muted" style={{ fontSize: '14px', lineHeight: '1.6', marginBottom: '24px' }}>
            Risk rules are enforced at the backend engine level before orders ever reach the broker adapter. If market conditions violate limits, orders are rejected without exception.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '24px' }}>
            <div style={{ background: 'var(--surface-card)', border: '1px solid var(--line)', borderRadius: '10px', padding: '18px' }}>
              <p className="eyebrow" style={{ marginBottom: '8px' }}>CAPITAL ALLOCATION</p>
              <strong style={{ fontSize: '24px', display: 'block', marginBottom: '4px' }}>$25,000.00</strong>
              <small className="muted">Starting trading balance pool</small>
            </div>

            <div style={{ background: 'var(--surface-card)', border: '1px solid var(--line)', borderRadius: '10px', padding: '18px' }}>
              <p className="eyebrow" style={{ marginBottom: '8px' }}>MAX POSITION CAP</p>
              <strong style={{ fontSize: '24px', display: 'block', marginBottom: '4px' }}>
                {config ? money(config.max_position) : '$5,000.00'}
              </strong>
              <small className="muted">Hard single-trade allocation ceiling</small>
            </div>

            <div style={{ background: 'var(--surface-card)', border: '1px solid var(--line)', borderRadius: '10px', padding: '18px' }}>
              <p className="eyebrow" style={{ marginBottom: '8px' }}>PROTECTIVE STOP LOSS</p>
              <strong style={{ fontSize: '24px', display: 'block', marginBottom: '4px', color: 'var(--rose)' }}>
                {config ? `${(Number(config.stop_loss) * 100).toFixed(0)}%` : '15%'}
              </strong>
              <small className="muted">Calculated immediately on fill price</small>
            </div>

            <div style={{ background: 'var(--surface-card)', border: '1px solid var(--line)', borderRadius: '10px', padding: '18px' }}>
              <p className="eyebrow" style={{ marginBottom: '8px' }}>DAILY LOSS CIRCUIT BREAKER</p>
              <strong style={{ fontSize: '24px', display: 'block', marginBottom: '4px', color: isLossTripped ? 'var(--red)' : 'var(--amber)' }}>
                −{config ? money(config.daily_loss_limit) : '$1,000.00'}
              </strong>
              <small className={isLossTripped ? 'text-danger' : 'muted'}>
                {isLossTripped ? 'CIRCUIT BREAKER TRIGGERED: ENTRIES HALTED' : 'Automatic pause on session breach'}
              </small>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', marginBottom: '24px' }}>
            <div style={{ background: 'var(--surface-card)', border: '1px solid var(--line)', borderRadius: '10px', padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <CheckCircleIcon className="w-4 h-4 positive" />
                <strong>Two-Stage Staged Profit Ratchet</strong>
              </div>
              <ul style={{ paddingLeft: '18px', fontSize: '13px', lineHeight: '1.8', color: 'var(--text)' }}>
                <li><b>Stage 1 (+10% Gain):</b> Automatically trims 50% of the position and ratchets the protective stop up to breakeven (entry price).</li>
                <li><b>Stage 2 (+20% Gain):</b> Automatically sells the remaining contracts, locking in full round-trip gains.</li>
              </ul>
            </div>

            <div style={{ background: 'var(--surface-card)', border: '1px solid var(--line)', borderRadius: '10px', padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <CheckCircleIcon className="w-4 h-4 cyan" />
                <strong>Pluggable Broker Adapters</strong>
              </div>
              <ul style={{ paddingLeft: '18px', fontSize: '13px', lineHeight: '1.8', color: 'var(--text)' }}>
                <li><b>Paper Broker ({status?.paper ? 'ACTIVE' : 'READY'}):</b> Quote-driven simulated execution with slippage modeling.</li>
                <li><b>Webull Open API:</b> Primary production broker (permanent API keys, official SDK signature).</li>
                <li><b>Charles Schwab:</b> Secondary OAuth broker with automatic PKCE state verification.</li>
              </ul>
            </div>
          </div>

          {/* Webull Developer Key Integration Card */}
          <div style={{ background: 'var(--surface-card)', border: '1px solid var(--line)', borderRadius: '10px', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <KeyIcon className="w-5 h-5 cyan" />
                <div>
                  <strong style={{ fontSize: '15px' }}>Webull OpenAPI Integration &amp; Key Verification</strong>
                  <p className="muted" style={{ fontSize: '12px' }}>How to obtain and verify developer credentials from Webull</p>
                </div>
              </div>
              <button
                type="button"
                onClick={copySnippet}
                style={{ fontSize: '12px', padding: '6px 12px', minHeight: '32px' }}
              >
                {copied ? <><CheckCircleIcon className="w-3 h-3 positive" /> Copied!</> : <><TerminalIcon className="w-3 h-3" /> Copy .env Config</>}
              </button>
            </div>

            <ol style={{ paddingLeft: '20px', fontSize: '13px', lineHeight: '1.8', color: 'var(--text)', marginBottom: '18px' }}>
              <li>Open <b>developer.webull.com</b> and sign in with your Webull brokerage account.</li>
              <li>Click <b>Create App</b>, choose <b>Trading &amp; Market Data</b>, and request the <b>Paper Trading (Simulation)</b> environment.</li>
              <li>Once approved, copy your <code>App Key</code>, <code>App Secret</code>, and <code>Account ID</code> into <code>.env</code>.</li>
              <li>Run the automated diagnostic check from terminal: <code>python scripts/verify_webull.py</code> to verify signature and balance.</li>
            </ol>

            <pre style={{ background: 'var(--base)', border: '1px solid var(--line)', borderRadius: '8px', padding: '16px', overflowX: 'auto', fontFamily: 'monospace', fontSize: '12px', color: '#93C5FD' }}>
              {envSnippet}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
