'use client';
import { ReactNode, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';
import LoginScreen from '../LoginScreen';
import ProtectionBanner from '../ProtectionBanner';

const COLLAPSE_KEY = 'alert_desk_sidebar_collapsed';

export default function AppShell({ children }: { children: ReactNode }) {
  const { isAuthenticated, ready } = useAuth();
  const [navOpen, setNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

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
      <div className="min-h-screen bg-[#1F1E1D] flex items-center justify-center text-sm text-[#B5B2A7]">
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
        className={`fixed inset-y-0 left-0 z-40 transform transition-transform lg:static lg:translate-x-0 ${
          navOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <Sidebar
          onNavigate={() => setNavOpen(false)}
          collapsed={navOpen ? false : collapsed}
          onCollapsedChange={handleCollapsedChange}
        />
      </div>
      <div className="flex-1 min-w-0 overflow-y-auto">
        <div className="lg:hidden sticky top-0 z-20 flex items-center justify-between gap-3 px-4 py-3 border-b border-[#3B3936] bg-[#1F1E1D]/95 backdrop-blur">
          <button
            onClick={() => setNavOpen(true)}
            className="px-3 py-1.5 rounded-lg border border-[#3B3936] text-xs text-[#FAF9F5]"
          >
            Menu
          </button>
          <span className="text-sm font-serif text-[#FAF9F5]">Alert Desk</span>
          <span className="w-14" />
        </div>
        <main className="max-w-[1280px] mx-auto p-6 sm:p-8 lg:p-10">
          <ProtectionBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
