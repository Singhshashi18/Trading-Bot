'use client';
import { ActivityIcon, TerminalIcon, ZapIcon, ShieldIcon, RadioIcon } from './Icons';

export type DeskTab = 'cockpit' | 'alerts' | 'trades' | 'risk' | 'bridge';

interface WorkstationNavProps {
  activeTab: DeskTab;
  onSelectTab: (tab: DeskTab) => void;
  eventsCount: number;
  tradesCount: number;
}

export default function WorkstationNav({
  activeTab,
  onSelectTab,
  eventsCount,
  tradesCount,
}: WorkstationNavProps) {
  const tabs = [
    { id: 'cockpit' as const, label: 'Trading Cockpit', icon: ActivityIcon },
    { id: 'alerts' as const, label: `Alert Stream & Simulator (${eventsCount})`, icon: TerminalIcon },
    { id: 'trades' as const, label: `Executions (${tradesCount})`, icon: ZapIcon },
    { id: 'risk' as const, label: 'Risk & Broker Engine', icon: ShieldIcon },
    { id: 'bridge' as const, label: 'Integrations & API Hub', icon: RadioIcon },
  ];

  return (
    <nav className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#415A77]/30 mb-6" aria-label="Trading Desk Views">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onSelectTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              isActive
                ? 'bg-[#1B263B] text-[#D4C4A8] border border-[#D4C4A8]/50 shadow-md'
                : 'text-[#8E9AAF] hover:text-[#F4F1DE] hover:bg-[#1B263B]/50'
            }`}
          >
            <Icon className="w-4 h-4" />
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}

