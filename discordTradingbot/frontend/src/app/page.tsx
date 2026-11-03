'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import BotStatusBar from '../components/BotStatusBar';
import MetricCards from '../components/MetricCards';
import ActivePositionsTable from '../components/ActivePositionsTable';
import LiveAlertStream from '../components/LiveAlertStream';
import TradeHistoryTable from '../components/TradeHistoryTable';
import EmergencyKillSwitchModal from '../components/EmergencyKillSwitchModal';
import SettingsModal from '../components/SettingsModal';
import AlertSimulator from '../components/AlertSimulator';
import DiscordBridgeGuide from '../components/DiscordBridgeGuide';
import RiskEngineView from '../components/RiskEngineView';
import PerformanceChart from '../components/PerformanceChart';
import {
  ActivityIcon,
  TerminalIcon,
  ShieldIcon,
  RadioIcon,
  ZapIcon,
  LockIcon,
  KeyIcon,
} from '../components/Icons';
import type { Position, RiskConfig, Status, Trade, TradingEvent } from '../lib/types';

export default function Home() {
  const [token, setToken] = useState('');
  const [draftToken, setDraftToken] = useState('');
  const [activeTab, setActiveTab] = useState<'cockpit' | 'alerts' | 'trades' | 'risk' | 'bridge'>('cockpit');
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

  const request = useCallback(
    async (path: string, method = 'GET', body?: unknown) => {
      const response = await fetch(`/api/${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
        cache: 'no-store',
      });
      if (!response.ok) {
        const message = await response.json().catch(() => ({}));
        throw new Error(message.detail || `Request failed (${response.status})`);
      }
      return response.json();
    },
    [token]
  );

  const refresh = useCallback(async () => {
    const [nextStatus, nextPositions, nextTrades, nextConfig] = await Promise.all([
      request('status'),
      request('positions'),
      request('trades'),
      request('config'),
    ]);
    setStatus(nextStatus);
    setPositions(nextPositions);
    setTrades(nextTrades);
    setConfig(nextConfig);
  }, [request]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const poll = () => {
      void refresh()
        .then(() => {
          if (active) setConnectionError('');
        })
        .catch((e) => {
          if (active) {
            setConnectionError(String(e.message));
            setConnected(false);
          }
        });
    };
    poll();
    void request('events')
      .then((data) => {
        if (active) setEvents(data);
      })
      .catch(() => {});
    const interval = setInterval(poll, 5000);
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      if (!active) return;
      socket = new WebSocket(
        `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/ws`,
        ['trading-v1', `auth.${token}`]
      );
      socket.onopen = () => {
        if (active) setConnected(true);
      };
      socket.onmessage = (message) => {
        if (!active) return;
        try {
          const event: TradingEvent = JSON.parse(message.data);
          if (event.event !== 'HEARTBEAT') {
            setEvents((previous) => [...previous, event].slice(-200));
            poll();
          }
        } catch {
          setError('Invalid event received from backend');
        }
      };
      socket.onerror = () => {
        if (active) setConnected(false);
      };
      socket.onclose = () => {
        if (active) {
          setConnected(false);
          retry = setTimeout(connect, 3000);
        }
      };
    };
    connect();
    return () => {
      active = false;
      clearInterval(interval);
      clearTimeout(retry);
      socket?.close();
    };
  }, [token, refresh, request]);

  const act = async (operation: () => Promise<unknown>, success: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await operation();
      await refresh();
      setNotice(success);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  // LOGIN SCREEN
  if (!token) {
    return (
      <div className="min-h-screen bg-[#0D1B2A] flex items-center justify-center p-4">
        <main className="bg-[#1B263B] border border-[#415A77]/50 rounded-3xl p-8 sm:p-10 max-w-md w-full shadow-2xl backdrop-blur-xl relative">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#D4C4A8] to-[#C2AF8F] text-[#0D1B2A] font-black flex items-center justify-center text-2xl shadow-lg border border-[#F4F1DE]/20">
              D
            </div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border border-[#778D7A]/50 bg-[#778D7A]/15 text-[#778D7A]">
              <span className="w-2 h-2 rounded-full bg-[#778D7A] animate-pulse-subtle" />
              DESK ONLINE
            </span>
          </div>

          <p className="text-[11px] font-bold text-[#8E9AAF] tracking-widest uppercase">
            DESHANN JACKSON &middot; PRIVATE TRADING DESK
          </p>
          <h1 className="text-3xl font-extrabold text-[#F4F1DE] tracking-tight mt-2 mb-3 leading-tight">
            Your execution.<br />Under control.
          </h1>
          <p className="text-sm text-[#8E9AAF] leading-relaxed mb-6">
            Connect to the local execution engine to monitor Discord signals, risk parameters, and broker orders.
          </p>

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              setToken(draftToken);
              setDraftToken('');
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="api-token" className="block text-xs font-bold text-[#F4F1DE] uppercase tracking-wider mb-2">
                Trading API token
              </label>
              <input
                id="api-token"
                type="password"
                required
                minLength={16}
                pattern="[A-Za-z0-9_-]+"
                autoComplete="off"
                placeholder="Enter 16+ character bearer token"
                value={draftToken}
                onChange={(e) => setDraftToken(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#0D1B2A] border border-[#415A77]/60 text-[#F4F1DE] font-mono text-sm focus:outline-none focus:border-[#D4C4A8] focus:ring-1 focus:ring-[#D4C4A8]"
              />
              <small className="text-[11px] text-[#8E9AAF] mt-1.5 block">
                Kept in memory for this tab. Reloading signs you out.
              </small>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 px-4 rounded-xl text-sm font-bold bg-[#D4C4A8] hover:bg-[#F4F1DE] text-[#0D1B2A] transition-all duration-200 shadow-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <LockIcon className="w-4 h-4" /> Connect trading desk →
            </button>

            <button
              type="button"
              onClick={() => setDraftToken('local-test-token-1234567890abcdef')}
              className="w-full py-2.5 px-3 rounded-lg text-xs font-semibold text-[#D4C4A8] bg-[#D4C4A8]/10 hover:bg-[#D4C4A8]/20 border border-dashed border-[#D4C4A8]/50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyIcon className="w-3.5 h-3.5" /> Fill Local Test Token (1234567890abcdef)
            </button>
          </form>
        </main>
      </div>
    );
  }

  // MAIN TRADING COCKPIT VIEW
  return (
    <div className="min-h-screen bg-[#0D1B2A] text-[#F4F1DE] antialiased">
      <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <BotStatusBar
          status={status}
          connected={connected}
          busy={busy}
          onPause={() =>
            void act(
              () => request('control/pause', 'POST', { paused: status?.state !== 'PAUSED' }),
              'Entry control updated.'
            )
          }
          onKill={() => setKillOpen(true)}
          onSettings={() => setSettingsOpen(true)}
        />

        {/* WORKSTATION TABS */}
        <nav className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#415A77]/30 mb-6" aria-label="Trading Desk Views">
          <button
            onClick={() => setActiveTab('cockpit')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'cockpit'
                ? 'bg-[#1B263B] text-[#D4C4A8] border border-[#D4C4A8]/50 shadow-md'
                : 'text-[#8E9AAF] hover:text-[#F4F1DE] hover:bg-[#1B263B]/50'
            }`}
          >
            <ActivityIcon className="w-4 h-4" />
            Trading Cockpit
          </button>
          <button
            onClick={() => setActiveTab('alerts')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'alerts'
                ? 'bg-[#1B263B] text-[#D4C4A8] border border-[#D4C4A8]/50 shadow-md'
                : 'text-[#8E9AAF] hover:text-[#F4F1DE] hover:bg-[#1B263B]/50'
            }`}
          >
            <TerminalIcon className="w-4 h-4" />
            Alert Stream &amp; Simulator ({events.length})
          </button>
          <button
            onClick={() => setActiveTab('trades')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'trades'
                ? 'bg-[#1B263B] text-[#D4C4A8] border border-[#D4C4A8]/50 shadow-md'
                : 'text-[#8E9AAF] hover:text-[#F4F1DE] hover:bg-[#1B263B]/50'
            }`}
          >
            <ZapIcon className="w-4 h-4" />
            Executions ({trades.length})
          </button>
          <button
            onClick={() => setActiveTab('risk')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'risk'
                ? 'bg-[#1B263B] text-[#D4C4A8] border border-[#D4C4A8]/50 shadow-md'
                : 'text-[#8E9AAF] hover:text-[#F4F1DE] hover:bg-[#1B263B]/50'
            }`}
          >
            <ShieldIcon className="w-4 h-4" />
            Risk &amp; Broker Engine
          </button>
          <button
            onClick={() => setActiveTab('bridge')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'bridge'
                ? 'bg-[#1B263B] text-[#D4C4A8] border border-[#D4C4A8]/50 shadow-md'
                : 'text-[#8E9AAF] hover:text-[#F4F1DE] hover:bg-[#1B263B]/50'
            }`}
          >
            <RadioIcon className="w-4 h-4" />
            Discord Bridge Hub
          </button>
        </nav>

        {/* NOTIFICATION BANNERS */}
        {(error || connectionError) && (
          <div role="alert" className="mb-6 p-4 rounded-xl border border-[#E63946] bg-[#E63946]/15 text-[#FB7185] flex items-center justify-between gap-4 text-xs font-bold">
            <span>{error || connectionError}</span>
            <button
              onClick={() => setToken('')}
              className="px-3 py-1 rounded bg-[#E63946] text-white hover:bg-[#B91C1C] transition-colors"
            >
              Reconnect
            </button>
          </div>
        )}
        {notice && (
          <div role="status" className="mb-6 p-4 rounded-xl border border-[#778D7A] bg-[#778D7A]/15 text-[#778D7A] text-xs font-bold">
            {notice}
          </div>
        )}

        {/* VIEW: COCKPIT */}
        {activeTab === 'cockpit' && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-[11px] font-bold text-[#8E9AAF] tracking-widest uppercase">SESSION OVERVIEW</p>
                <h2 className="text-2xl font-extrabold text-[#F4F1DE] tracking-tight mt-1">Capital, with guardrails.</h2>
              </div>
              <p className="text-xs text-[#8E9AAF]">
                {status
                  ? status.paper
                    ? 'Paper environment · simulated execution'
                    : 'Live environment · real capital'
                  : 'Awaiting verified account status'}
              </p>
            </div>

            <MetricCards status={status} />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <PerformanceChart status={status} trades={trades} />
                <ActivePositionsTable
                  positions={positions}
                  busy={busy || !status}
                  onAction={(p, action) =>
                    void act(
                      () => request('positions/action', 'POST', { action, contract: p.contract }),
                      'Position instruction submitted. Check execution history for fills.'
                    )
                  }
                />
                <TradeHistoryTable trades={trades} />
              </div>
              <div className="lg:col-span-1">
                <LiveAlertStream events={events} />
              </div>
            </div>
          </>
        )}

        {/* VIEW: ALERTS & SIMULATOR */}
        {activeTab === 'alerts' && (
          <div className="space-y-6">
            <AlertSimulator token={token} onSent={() => void refresh()} />
            <LiveAlertStream events={events} />
          </div>
        )}

        {/* VIEW: EXECUTIONS */}
        {activeTab === 'trades' && (
          <div>
            <TradeHistoryTable trades={trades} />
          </div>
        )}

        {/* VIEW: RISK & BROKER ENGINE */}
        {activeTab === 'risk' && (
          <div>
            <RiskEngineView
              status={status}
              config={config}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          </div>
        )}

        {/* VIEW: DISCORD BRIDGE HUB */}
        {activeTab === 'bridge' && (
          <div>
            <DiscordBridgeGuide token={token} />
          </div>
        )}

        <footer className="mt-12 pt-6 border-t border-[#415A77]/30 flex flex-wrap justify-between items-center gap-4 text-xs text-[#8E9AAF]">
          <span>Risk first. Every order accounted for.</span>
          <span>15s holdings reconciliation &middot; 2s risk monitor</span>
        </footer>

        {killOpen && (
          <EmergencyKillSwitchModal
            busy={busy}
            onClose={() => setKillOpen(false)}
            onConfirm={async () => {
              await act(async () => {
                const result = await request('control/kill-switch', 'POST', { confirm: 'LIQUIDATE' });
                if (!result.complete)
                  throw new Error(`Emergency stop latched. ${result.errors.join('; ')}`);
                setKillOpen(false);
              }, 'Emergency stop latched. Broker confirmed all requested exits.');
            }}
          />
        )}

        {settingsOpen && config && (
          <SettingsModal
            config={config}
            busy={busy}
            onClose={() => setSettingsOpen(false)}
            onSave={async (c) => {
              await act(async () => {
                await request('config', 'PUT', c);
                setSettingsOpen(false);
              }, 'Risk settings saved.');
            }}
          />
        )}
      </main>
    </div>
  );
}
