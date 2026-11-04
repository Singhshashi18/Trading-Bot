'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ActivityIcon,
  TerminalIcon,
  ZapIcon,
  ShieldIcon,
  RadioIcon,
  KeyIcon,
  SlidersIcon,
  LockIcon,
} from '../Icons';

const navItems = [
  { href: '/', label: 'Cockpit', icon: ActivityIcon },
  { href: '/alerts', label: 'Alerts', icon: TerminalIcon },
  { href: '/positions', label: 'Positions', icon: ZapIcon },
  { href: '/orders', label: 'Orders', icon: LockIcon },
  { href: '/history', label: 'History', icon: RadioIcon },
  { href: '/risk', label: 'Risk and limits', icon: ShieldIcon },
  { href: '/sources', label: 'Alert sources', icon: RadioIcon },
  { href: '/api-keys', label: 'API keys', icon: KeyIcon },
  { href: '/settings', label: 'Settings', icon: SlidersIcon },
];

export default function Sidebar({ broker = 'Webull', paper = true }: { broker?: string; paper?: boolean }) {
  const pathname = usePathname();

  return (
    <aside className="w-[248px] shrink-0 min-h-screen bg-[#181716] border-r border-[#3B3936] flex flex-col justify-between p-4 sticky top-0 h-screen overflow-y-auto">
      <div>
        <div className="flex items-center gap-3 px-2 py-3 mb-6">
          <div className="w-[34px] h-[34px] rounded-xl bg-[#D97757] text-[#FAF9F5] font-serif font-bold text-lg flex items-center justify-center shadow-md">
            D
          </div>
          <div>
            <h1 className="text-base font-serif font-medium text-[#FAF9F5] leading-tight">Alert Desk</h1>
            <p className="text-xs text-[#B5B2A7] leading-tight">Options automation</p>
          </div>
        </div>

        <nav className="space-y-1" aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-[#2F2D2A] text-[#FAF9F5] font-semibold'
                    : 'text-[#B5B2A7] hover:text-[#FAF9F5] hover:bg-[#262523]/60'
                }`}
              >
                {isActive && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-[#D97757] rounded-r-full" />
                )}
                <Icon className={`w-4 h-4 ${isActive ? 'text-[#FAF9F5]' : 'text-[#B5B2A7]'}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-6 bg-[#262523] border border-[#3B3936] rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="w-2 h-2 rounded-full bg-[#86C79A] animate-pulse-subtle" />
          <span className="text-xs font-semibold text-[#FAF9F5]">Bot running</span>
        </div>
        <p className="text-[11px] text-[#B5B2A7]">
          {paper ? 'Paper account' : 'Live account'} &middot; {broker}
        </p>
        <p className="text-[10px] text-[#B5B2A7]/80 mt-1">Last broker sync 12s ago</p>
      </div>
    </aside>
  );
}
