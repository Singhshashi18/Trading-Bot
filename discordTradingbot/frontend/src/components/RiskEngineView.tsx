'use client';
import { money, type RiskConfig, type Status } from '../lib/types';
import { ShieldIcon, SlidersIcon, CheckCircleIcon } from './Icons';

export default function RiskEngineView({
  status,
  config,
  onOpenSettings,
}: {
  status: Status | null;
  config: RiskConfig | null;
  onOpenSettings: () => void;
}) {
  const pnl = Number(status?.daily_pnl || 0);
  const isLossTripped = pnl <= -Number(config?.daily_loss_limit || 1000);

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

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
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
                <li><b>Paper Broker (Active):</b> Quote-driven simulated execution with slippage modeling.</li>
                <li><b>Webull Open API:</b> Primary production broker (permanent API keys, official SDK signature).</li>
                <li><b>Charles Schwab:</b> Secondary OAuth broker with automatic PKCE state verification.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
