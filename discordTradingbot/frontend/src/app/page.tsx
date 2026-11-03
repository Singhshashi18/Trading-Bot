'use client';
import { useState } from 'react';
import BotStatusBar from '../components/BotStatusBar';
import AlertSimulator from '../components/AlertSimulator';
import LiveAlertStream from '../components/LiveAlertStream';
import TradeHistoryTable from '../components/TradeHistoryTable';
import RiskEngineView from '../components/RiskEngineView';
import DiscordBridgeGuide from '../components/DiscordBridgeGuide';
import EmergencyKillSwitchModal from '../components/EmergencyKillSwitchModal';
import SettingsModal from '../components/SettingsModal';
import LoginView from '../components/LoginView';
import WorkstationNav, { type DeskTab } from '../components/WorkstationNav';
import CockpitView from '../components/CockpitView';
import { useTradingDesk } from '../hooks/useTradingDesk';

export default function Home() {
  const [activeTab, setActiveTab] = useState<DeskTab>('cockpit');
  const [killOpen, setKillOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const desk = useTradingDesk();

  if (!desk.token) {
    return <LoginView onConnect={(token) => desk.setToken(token)} />;
  }

  return (
    <div className="min-h-screen bg-[#0D1B2A] text-[#F4F1DE] antialiased">
      <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <BotStatusBar
          status={desk.status}
          connected={desk.connected}
          busy={desk.busy}
          onPause={() =>
            void desk.act(
              () => desk.request('control/pause', 'POST', { paused: desk.status?.state !== 'PAUSED' }),
              'Entry control updated.'
            )
          }
          onKill={() => setKillOpen(true)}
          onSettings={() => setSettingsOpen(true)}
        />

        <WorkstationNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          eventsCount={desk.events.length}
          tradesCount={desk.trades.length}
        />

        {(desk.error || desk.connectionError) && (
          <div role="alert" className="mb-6 p-4 rounded-xl border border-[#E63946] bg-[#E63946]/15 text-[#FB7185] flex items-center justify-between gap-4 text-xs font-bold">
            <span>{desk.error || desk.connectionError}</span>
            <button
              onClick={desk.logout}
              className="px-3 py-1 rounded bg-[#E63946] text-white hover:bg-[#B91C1C] transition-colors"
            >
              Reconnect
            </button>
          </div>
        )}
        {desk.notice && (
          <div role="status" className="mb-6 p-4 rounded-xl border border-[#778D7A] bg-[#778D7A]/15 text-[#778D7A] text-xs font-bold">
            {desk.notice}
          </div>
        )}

        {activeTab === 'cockpit' && (
          <CockpitView
            status={desk.status}
            positions={desk.positions}
            trades={desk.trades}
            events={desk.events}
            busy={desk.busy}
            onPositionAction={(p, action) =>
              void desk.act(
                () => desk.request('positions/action', 'POST', { action, contract: p.contract }),
                'Position instruction submitted. Check execution history for fills.'
              )
            }
          />
        )}

        {activeTab === 'alerts' && (
          <div className="space-y-6">
            <AlertSimulator token={desk.token} onSent={() => void desk.refresh()} />
            <LiveAlertStream events={desk.events} />
          </div>
        )}

        {activeTab === 'trades' && <TradeHistoryTable trades={desk.trades} />}

        {activeTab === 'risk' && (
          <RiskEngineView
            status={desk.status}
            config={desk.config}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {activeTab === 'bridge' && <DiscordBridgeGuide token={desk.token} />}

        <footer className="mt-12 pt-6 border-t border-[#415A77]/30 flex flex-wrap justify-between items-center gap-4 text-xs text-[#8E9AAF]">
          <span>Risk first. Every order accounted for.</span>
          <span>15s holdings reconciliation &middot; 2s risk monitor</span>
        </footer>

        {killOpen && (
          <EmergencyKillSwitchModal
            busy={desk.busy}
            onClose={() => setKillOpen(false)}
            onConfirm={async () => {
              await desk.act(async () => {
                const result = await desk.request('control/kill-switch', 'POST', { confirm: 'LIQUIDATE' });
                if (!result.complete)
                  throw new Error(`Emergency stop latched. ${result.errors.join('; ')}`);
                setKillOpen(false);
              }, 'Emergency stop latched. Broker confirmed all requested exits.');
            }}
          />
        )}

        {settingsOpen && desk.config && (
          <SettingsModal
            config={desk.config}
            busy={desk.busy}
            onClose={() => setSettingsOpen(false)}
            onSave={async (c) => {
              await desk.act(async () => {
                await desk.request('config', 'PUT', c);
                setSettingsOpen(false);
              }, 'Risk settings saved.');
            }}
          />
        )}
      </main>
    </div>
  );
}
