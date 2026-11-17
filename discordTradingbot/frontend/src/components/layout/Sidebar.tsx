'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { authHeaders } from '../../lib/auth';
import {
  ActivityIcon,
  TerminalIcon,
  ZapIcon,
  ShieldIcon,
  SlidersIcon,
  LockIcon,
  RadioIcon,
} from '../Icons';
import type { Status } from '../../lib/types';

const COLLAPSE_KEY = 'alert_desk_sidebar_collapsed';

const navItems = [
  { href: '/', label: 'Cockpit', icon: ActivityIcon },
  { href: '/alerts', label: 'Discord Alerts', icon: TerminalIcon },
  { href: '/positions', label: 'Positions', icon: ZapIcon },
  { href: '/orders', label: 'Orders', icon: LockIcon },
  { href: '/history', label: 'History', icon: RadioIcon },
  { href: '/risk', label: 'Risk and limits', icon: ShieldIcon },
  { href: '/concentration', label: 'Concentration', icon: ShieldIcon },
  { href: '/health', label: 'Health', icon: ActivityIcon },
  { href: '/sources', label: 'Sources', icon: RadioIcon },
  { href: '/settings', label: 'Settings', icon: SlidersIcon },
];

function ChevronIcon({ className = 'w-4 h-4', flip = false }: { className?: string; flip?: boolean }) {
  return (
    <svg
      className={`${className} transition-transform ${flip ? 'rotate-180' : ''}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

export default function Sidebar({
  onNavigate,
  collapsed,
  onCollapsedChange,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  onCollapsedChange?: (next: boolean) => void;
}) {
  const pathname = usePathname();
  const { user, logout, token } = useAuth();
  const [status, setStatus] = useState<Status | null>(null);
  const [syncedAt, setSyncedAt] = useState<Date | null>(null);
  const [internalCollapsed, setInternalCollapsed] = useState(false);

  const isCollapsed = collapsed ?? internalCollapsed;
  const setCollapsed = (next: boolean) => {
    onCollapsedChange?.(next);
    if (collapsed === undefined) setInternalCollapsed(next);
  };

  useEffect(() => {
    if (collapsed !== undefined) return;
    try {
      setInternalCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/status', { headers: authHeaders(token), cache: 'no-store' });
        if (!res.ok || !active) return;
        setStatus(await res.json());
        setSyncedAt(new Date());
      } catch {
        /* keep last known */
      }
    };
    void load();
    const id = setInterval(() => void load(), 5000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [token]);

  const toggleCollapsed = () => {
    const next = !isCollapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  const paused =
    status?.state === 'PAUSED' ||
    status?.state === 'PAUSED_CIRCUIT_BREAKER' ||
    status?.state === 'EMERGENCY_STOP';
  const broker = status?.active_broker ? status.active_broker : '—';
  const paper = status?.paper ?? true;
  const ago = syncedAt ? Math.max(0, Math.round((Date.now() - syncedAt.getTime()) / 1000)) : null;
  const stateLabel = status ? status.state.replaceAll('_', ' ') : 'Connecting…';

  return (
    <aside
      className={`shrink-0 min-h-screen bg-[#181716] border-r border-[#3B3936] flex flex-col justify-between sticky top-0 h-screen overflow-y-auto overflow-x-hidden transition-[width] duration-200 ease-out ${
        isCollapsed ? 'w-[72px] p-2' : 'w-[248px] p-4'
      }`}
    >
      <div>
        <div className={`flex items-center mb-6 ${isCollapsed ? 'flex-col gap-2 px-0 py-2' : 'gap-3 px-2 py-3'}`}>
          <div className="w-[34px] h-[34px] rounded-xl bg-[#D97757] text-[#FAF9F5] font-serif font-bold text-lg flex items-center justify-center shadow-md shrink-0">
            D
          </div>
          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-serif font-medium text-[#FAF9F5] leading-tight">Alert Desk</h1>
              <p className="text-xs text-[#B5B2A7] leading-tight">Options automation</p>
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!isCollapsed}
            className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#3B3936] text-[#B5B2A7] hover:text-[#FAF9F5] hover:bg-[#262523] transition-colors shrink-0"
          >
            <ChevronIcon className="w-4 h-4" flip={isCollapsed} />
          </button>
        </div>

        <nav className="space-y-1" aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                title={item.label}
                className={`relative flex items-center rounded-xl text-sm font-medium transition-all ${
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5'
                } ${
                  isActive
                    ? 'bg-[#2F2D2A] text-[#FAF9F5] font-semibold'
                    : 'text-[#B5B2A7] hover:text-[#FAF9F5] hover:bg-[#262523]/60'
                }`}
              >
                {isActive && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-[#D97757] rounded-r-full" />
                )}
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#FAF9F5]' : 'text-[#B5B2A7]'}`} />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className={`mt-6 ${isCollapsed ? 'space-y-2' : ''}`}>
        {!isCollapsed ? (
          <div className="bg-[#262523] border border-[#3B3936] rounded-2xl p-4 shadow-sm mb-3">
            <div className="flex items-center gap-2 mb-1.5">
              <span
                className={`w-2 h-2 rounded-full ${paused ? 'bg-[#EE8A7B]' : 'bg-[#86C79A] animate-pulse-subtle'}`}
              />
              <span className="text-xs font-semibold text-[#FAF9F5]">{stateLabel}</span>
            </div>
            <p className="text-[11px] text-[#B5B2A7]">
              {paper ? 'Paper account' : 'Live account'} · {String(broker).toUpperCase()}
            </p>
            <p className="text-[10px] text-[#B5B2A7]/80 mt-1">
              {ago === null ? 'Waiting for first sync' : `Last status sync ${ago}s ago`}
            </p>
          </div>
        ) : (
          <div
            className="flex justify-center mb-2"
            title={`${stateLabel} · ${paper ? 'Paper' : 'Live'} · ${String(broker).toUpperCase()}`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${paused ? 'bg-[#EE8A7B]' : 'bg-[#86C79A] animate-pulse-subtle'}`}
            />
          </div>
        )}

        {!isCollapsed ? (
          <div className="bg-[#262523]/70 border border-[#3B3936]/60 rounded-xl p-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#D97757]/20 text-[#D97757] text-xs font-bold flex items-center justify-center shrink-0 border border-[#D97757]/30">
                DJ
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#FAF9F5] truncate">{user?.name || 'Deshann Jackson'}</p>
                <p className="text-[10px] text-[#86C79A] truncate leading-none">● Session unlocked</p>
              </div>
            </div>
            <button
              onClick={logout}
              title="Sign out of trading desk"
              className="text-[11px] font-medium text-[#B5B2A7] hover:text-[#EE8A7B] transition-colors px-2 py-1 rounded hover:bg-[#181716]"
            >
              Sign out
            </button>
          </div>
        ) : (
          <button
            onClick={logout}
            title="Sign out"
            className="w-full flex justify-center py-2 rounded-lg text-[#B5B2A7] hover:text-[#EE8A7B] hover:bg-[#262523] transition-colors"
          >
            <div className="w-7 h-7 rounded-lg bg-[#D97757]/20 text-[#D97757] text-xs font-bold flex items-center justify-center border border-[#D97757]/30">
              DJ
            </div>
          </button>
        )}
      </div>
    </aside>
  );
}
