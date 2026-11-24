'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { useUiPrefs } from '../../context/UiPrefsContext';
import { authHeaders } from '../../lib/auth';
import { deskTone, formatDeskState, toneDotClass } from '../../lib/statusTone';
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
  { href: '/integrations', label: 'Integrations', icon: RadioIcon },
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
  onOpenPalette,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  onCollapsedChange?: (next: boolean) => void;
  onOpenPalette?: () => void;
}) {
  const pathname = usePathname();
  const { user, logout, token } = useAuth();
  const { density, toggleDensity, pushToast } = useUiPrefs();
  const [status, setStatus] = useState<Status | null>(null);

  const handleSignOut = () => {
    pushToast('You are signed out of the trading desk.', 'info', 'Signed out');
    logout();
  };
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

  const tone = deskTone(status?.state);
  const broker = status?.active_broker ? status.active_broker : '—';
  const paper = status?.paper ?? true;
  const ago = syncedAt ? Math.max(0, Math.round((Date.now() - syncedAt.getTime()) / 1000)) : null;
  const stateLabel = status ? formatDeskState(status.state) : 'Connecting…';

  return (
    <aside
      className={`shrink-0 min-h-screen bg-[var(--sidebar)] border-r border-[var(--border)] flex flex-col justify-between sticky top-0 h-screen overflow-y-auto overflow-x-hidden transition-[width] duration-200 ease-out ${
        isCollapsed ? 'w-[72px] p-2' : 'w-[248px] p-4'
      }`}
    >
      <div>
        <div className={`flex items-center mb-5 ${isCollapsed ? 'flex-col gap-2 px-0 py-2' : 'gap-3 px-1 py-2'}`}>
          <div className="w-[34px] h-[34px] rounded-xl bg-[var(--accent)] text-[var(--text)] font-display font-bold text-lg flex items-center justify-center shadow-md shrink-0">
            D
          </div>
          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-display font-medium text-[var(--text)] leading-tight">Alert Desk</h1>
              <p className="text-xs text-[var(--muted)] leading-tight">Options automation</p>
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!isCollapsed}
            className="hidden lg:inline-flex desk-focus items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors shrink-0"
          >
            <ChevronIcon className="w-4 h-4" flip={isCollapsed} />
          </button>
        </div>

        {!isCollapsed && (
          <button
            type="button"
            onClick={onOpenPalette}
            className="desk-focus w-full mb-3 flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-inset)] text-[11px] text-[var(--muted)] hover:text-[var(--text)]"
          >
            <span>Search commands…</span>
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[var(--border)]">⌘K</kbd>
          </button>
        )}

        <nav className="space-y-0.5" aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                title={item.label}
                className={`desk-focus relative flex items-center rounded-[var(--radius-sm)] font-medium transition-colors ${
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5'
                } ${
                  isActive
                    ? 'bg-[var(--surface-2)] text-[var(--text)]'
                    : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)]/70'
                }`}
                style={{ fontSize: 'var(--nav-label-size)' }}
              >
                {isActive && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-[var(--accent)] rounded-r-full" />
                )}
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--text)]' : 'text-[var(--muted)]'}`} />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className={`mt-6 ${isCollapsed ? 'space-y-2' : 'space-y-2'}`}>
        {!isCollapsed ? (
          <div className="panel p-3.5 mb-1">
            <div className="flex items-center gap-2 mb-1.5">
              <span className={`w-2 h-2 rounded-full ${toneDotClass(tone)}`} />
              <span className="text-xs font-semibold text-[var(--text)]">{stateLabel}</span>
            </div>
            <p className="text-[11px] text-[var(--muted)]">
              {paper ? 'Paper account' : 'Live account'} · {String(broker).toUpperCase()}
            </p>
            <p className="text-[10px] text-[var(--muted)] mt-1">
              {ago === null ? 'Waiting for first sync' : `Synced ${ago}s ago`}
            </p>
          </div>
        ) : (
          <div
            className="flex justify-center mb-2"
            title={`${stateLabel} · ${paper ? 'Paper' : 'Live'} · ${String(broker).toUpperCase()}`}
          >
            <span className={`w-2.5 h-2.5 rounded-full ${toneDotClass(tone)}`} />
          </div>
        )}

        {!isCollapsed && (
          <button
            type="button"
            onClick={toggleDensity}
            className="desk-focus w-full text-left px-3 py-2 rounded-[var(--radius-sm)] text-[11px] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] border border-transparent hover:border-[var(--border)]"
            title="Toggle layout density"
          >
            Density · {density === 'compact' ? 'Compact' : 'Comfortable'}
          </button>
        )}

        {!isCollapsed ? (
          <div className="flex items-center justify-between gap-2 px-1 py-1">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold flex items-center justify-center shrink-0 border border-[rgba(217,119,87,0.3)]">
                DJ
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--text)] truncate">{user?.name || 'Deshann Jackson'}</p>
                <p className="text-[10px] text-[var(--gain-text)] truncate leading-none">Session unlocked</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out of trading desk"
              className="desk-focus text-[11px] font-medium text-[var(--muted)] hover:text-[var(--loss)] transition-colors px-2 py-1 rounded"
            >
              Sign out
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out"
            className="desk-focus w-full flex justify-center py-2 rounded-[var(--radius-sm)] text-[var(--muted)] hover:text-[var(--loss)] hover:bg-[var(--surface)] transition-colors"
          >
            <div className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold flex items-center justify-center border border-[rgba(217,119,87,0.3)]">
              DJ
            </div>
          </button>
        )}
      </div>
    </aside>
  );
}
