import type {Status} from '../lib/types';
export default function BotStatusBar({status, connected, busy, onPause, onKill, onSettings}: {status: Status | null; connected: boolean; busy: boolean; onPause: () => void; onKill: () => void; onSettings: () => void}) {
  return <header className="statusbar"><div className="brand"><span className="brand-mark">D</span><div><h1>Trading cockpit</h1><p>DESHANN JACKSON / OPTIONS AUTOMATION</p></div></div>
    <div className="status-actions"><span className={`badge ${connected ? 'positive' : 'warning'}`}><i className={connected ? 'pulse' : ''}/> {connected ? 'Live events' : 'Reconnecting'}</span>
      <span className="badge">{status ? `${status.active_broker.toUpperCase()} · ${status.paper ? 'PAPER' : 'LIVE'}` : 'CONNECTING'}</span>
      <button onClick={onSettings} disabled={busy}>Settings</button><button disabled={busy || !status || !['RUNNING', 'PAUSED'].includes(status.state)} onClick={onPause}>{status?.state === 'PAUSED' ? 'Resume entries' : 'Pause entries'}</button>
      <button className="danger" onClick={onKill} disabled={busy || !status}>Emergency stop</button></div></header>;
}
