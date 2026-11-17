'use client';

import { ReactNode, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';
import LoginScreen from '../LoginScreen';
import ProtectionBanner from '../ProtectionBanner';
import ToastHost from '../ui/ToastHost';
import CommandPalette from '../CommandPalette';

const COLLAPSE_KEY = 'alert_desk_sidebar_collapsed';

export default function AppShell({ children }: { children: ReactNode }) {
  const { isAuthenticated, ready } = useAuth();
  const [navOpen, setNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    setNavOpen(false);
  }, [children]);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    const onKey = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isAuthenticated]);

  const handleCollapsedChange = (next: boolean) => {
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-[var(--muted)]">
        Checking desk session…
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  return (
    <div className="flex min-h-screen relative">
      {navOpen && (
        <button
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setNavOpen(false)}
        />
      )}
      <div
        className={`fixed inset-y-0 left-0 z-40 transform transition-transform duration-200 lg:static lg:translate-x-0 ${
          navOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <Sidebar
          onNavigate={() => setNavOpen(false)}
          collapsed={navOpen ? false : collapsed}
          onCollapsedChange={handleCollapsedChange}
          onOpenPalette={() => setPaletteOpen(true)}
        />
      </div>
      <div className="flex-1 min-w-0 overflow-y-auto">
        <div className="lg:hidden sticky top-0 z-20 flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border)] bg-[rgba(26,25,24,0.92)] backdrop-blur">
          <button
            onClick={() => setNavOpen(true)}
            className="desk-focus px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] text-xs text-[var(--text)]"
          >
            Menu
          </button>
          <span className="text-sm font-display text-[var(--text)]">Alert Desk</span>
          <button
            onClick={() => setPaletteOpen(true)}
            className="desk-focus text-[10px] text-[var(--muted)] px-2 py-1 rounded border border-[var(--border)]"
          >
            ⌘K
          </button>
        </div>
        <main
          className="max-w-[1280px] mx-auto"
          style={{ padding: 'var(--space-page)' }}
        >
          <ProtectionBanner />
          {children}
        </main>
      </div>
      <ToastHost />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
