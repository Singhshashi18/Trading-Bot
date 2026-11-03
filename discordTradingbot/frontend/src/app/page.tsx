'use client';
import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react';
import BotStatusBar from '../components/BotStatusBar';
import MetricCards from '../components/MetricCards';
import ActivePositionsTable from '../components/ActivePositionsTable';
import LiveAlertStream from '../components/LiveAlertStream';
import TradeHistoryTable from '../components/TradeHistoryTable';
import EmergencyKillSwitchModal from '../components/EmergencyKillSwitchModal';
import SettingsModal from '../components/SettingsModal';
import type {Position, RiskConfig, Status, Trade, TradingEvent} from '../lib/types';

export default function Home() {
  const [token, setToken] = useState('');
  const [draftToken, setDraftToken] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [events, setEvents] = useState<TradingEvent[]>([]);
  const [config, setConfig] = useState<RiskConfig | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [killOpen, setKillOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const busyRef = useRef(false);
  const request = useCallback(async (path: string, method='GET', body?: unknown) => {
    const response = await fetch(`/api/${path}`, {method, headers: {'Content-Type': 'application/json', Authorization: `Bearer ${token}`}, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(12000), cache: 'no-store'});
    if (!response.ok) { const message = await response.json().catch(() => ({})); throw new Error(message.detail || `Request failed (${response.status})`); }
    return response.json();
  }, [token]);
  const refresh = useCallback(async () => {
    const [nextStatus, nextPositions, nextTrades, nextConfig] = await Promise.all([request('status'), request('positions'), request('trades'), request('config')]);
    setStatus(nextStatus); setPositions(nextPositions); setTrades(nextTrades); setConfig(nextConfig);
  }, [request]);
  useEffect(() => {
    if (!token) return;
    let active = true;
    const poll = () => {void refresh().then(() => {if (active) setConnectionError('');}).catch(e => {if (active) {setConnectionError(String(e.message)); setConnected(false);}});};
    poll();
    void request('events').then(data => {if (active) setEvents(data);}).catch(() => {});
    const interval = setInterval(poll, 5000);
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      if (!active) return;
      socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/ws`, ['trading-v1', `auth.${token}`]);
      socket.onopen = () => {if (active) setConnected(true);};
      socket.onmessage = message => {if (!active) return; try {const event: TradingEvent = JSON.parse(message.data); if (event.event !== 'HEARTBEAT') {setEvents(previous => [...previous, event].slice(-200)); poll();}} catch {setError('Invalid event received from backend');}};
      socket.onerror = () => {if (active) setConnected(false);};
      socket.onclose = () => {if (active) {setConnected(false); retry = setTimeout(connect, 3000);}};
    };
    connect();
    return () => {active = false; clearInterval(interval); clearTimeout(retry); socket?.close();};
  }, [token, refresh, request]);
  const act = async (operation: () => Promise<unknown>, success: string) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    try {await operation(); await refresh(); setNotice(success);} catch (e) {setError(e instanceof Error ? e.message : 'Action failed');} finally {busyRef.current = false; setBusy(false);}
  };
  if (!token) return <main className="login"><div className="brand-mark">D</div><p className="eyebrow">DESHANN / PRIVATE TRADING DESK</p><h1>Your execution.<br/>Under control.</h1><p>Connect to the local backend to monitor alerts, exposure and risk controls.</p><form onSubmit={(e: FormEvent) => {e.preventDefault(); setToken(draftToken); setDraftToken('');}}><label htmlFor="api-token">Trading API token</label><input id="api-token" type="password" required minLength={16} pattern="[A-Za-z0-9_-]+" autoComplete="off" value={draftToken} onChange={e => setDraftToken(e.target.value)}/><small>Kept in memory for this tab. Reloading signs you out.</small><button className="primary">Connect trading desk →</button></form></main>;
  return <main className="cockpit"><BotStatusBar status={status} connected={connected} busy={busy} onPause={() => void act(() => request('control/pause', 'POST', {paused: status?.state !== 'PAUSED'}), 'Entry control updated.')} onKill={() => setKillOpen(true)} onSettings={() => setSettingsOpen(true)}/>
    {(error || connectionError) && <div role="alert" className="banner error">{error || connectionError}<button onClick={() => setToken('')}>Reconnect</button></div>}{notice && <div role="status" className="banner">{notice}</div>}
    <div className="overview-heading"><div><p className="eyebrow">SESSION OVERVIEW</p><h2>Capital, with guardrails.</h2></div><p className="muted">{status ? (status.paper ? 'Paper environment · simulated execution' : 'Live environment · real capital') : 'Awaiting verified account status'}</p></div>
    <MetricCards status={status}/><div className="workspace-grid"><div><ActivePositionsTable positions={positions} busy={busy || !status} onAction={(p, action) => void act(() => request('positions/action', 'POST', {action, contract: p.contract}), 'Position instruction submitted. Check execution history for fills.')}/><TradeHistoryTable trades={trades}/></div><LiveAlertStream events={events}/></div>
    <footer><span>Risk first. Every order accounted for.</span><span>15s holdings reconciliation · 2s risk monitor</span></footer>
    {killOpen && <EmergencyKillSwitchModal busy={busy} onClose={() => setKillOpen(false)} onConfirm={async () => {await act(async () => {const result = await request('control/kill-switch', 'POST', {confirm: 'LIQUIDATE'}); if (!result.complete) throw new Error(`Emergency stop latched. ${result.errors.join('; ')}`); setKillOpen(false);}, 'Emergency stop latched. Broker confirmed all requested exits.');}}/>}
    {settingsOpen && config && <SettingsModal config={config} busy={busy} onClose={() => setSettingsOpen(false)} onSave={async c => {await act(async () => {await request('config', 'PUT', c); setSettingsOpen(false);}, 'Risk settings saved.');}}/>}
  </main>;
}
