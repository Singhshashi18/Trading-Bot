import {money, type Status} from '../lib/types';
export default function MetricCards({status}: {status: Status | null}) {
  const pnl = Number(status?.daily_pnl || 0);
  return <section className="metrics" aria-label="Account metrics">
    <article><p>ACCOUNT EQUITY</p><strong>{status ? money(status.equity) : '—'}</strong><small>Available cash {status ? money(status.balance) : '—'}</small></article>
    <article><p>TODAY’S NET P&amp;L</p><strong className={pnl >= 0 ? 'positive' : 'negative'}>{status ? `${pnl > 0 ? '+' : ''}${money(pnl)}` : '—'}</strong><small>Target {status ? money(status.daily_target) : '$1,000.00'} · UTC session</small></article>
    <article><p>DAILY LOSS CAPACITY</p><strong>{status ? money(Math.max(0, Number(status.daily_loss_limit) + Math.min(0, pnl))) : '—'}</strong><meter min="0" max={Number(status?.daily_loss_limit || 1000)} value={Math.max(0, Number(status?.daily_loss_limit || 1000) + Math.min(0, pnl))} aria-label="Remaining daily loss capacity"/><small>Entries halt at −{status ? money(status.daily_loss_limit) : '$1,000.00'}</small></article>
    <article><p>OPEN POSITIONS</p><strong>{status?.open_positions ?? '—'} <span className="metric-unit">/ 4 max</span></strong><small className={status?.state === 'RUNNING' ? 'positive' : 'warning'}>{status?.state.replaceAll('_', ' ') || 'Awaiting backend'}</small></article>
  </section>;
}
