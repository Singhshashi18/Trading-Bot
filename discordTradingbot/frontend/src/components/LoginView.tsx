'use client';
import { useState, type FormEvent } from 'react';
import { LockIcon, KeyIcon } from './Icons';

interface LoginViewProps {
  onConnect: (token: string) => void;
}

export default function LoginView({ onConnect }: LoginViewProps) {
  const [draftToken, setDraftToken] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (draftToken.trim()) {
      onConnect(draftToken.trim());
      setDraftToken('');
    }
  };

  const handleQuickConnect = () => {
    const testToken = 'local-test-token-1234567890abcdef';
    setDraftToken(testToken);
    onConnect(testToken);
  };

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

        <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
          <div>
            <label htmlFor="trading-token-field" className="block text-xs font-bold text-[#F4F1DE] uppercase tracking-wider mb-2">
              Trading API token
            </label>
            <input
              id="trading-token-field"
              name="trading_session_token_key"
              type="password"
              required
              minLength={16}
              pattern="[A-Za-z0-9_-]+"
              autoComplete="new-password"
              data-1p-ignore="true"
              data-lpignore="true"
              placeholder="Enter 16+ character bearer token"
              value={draftToken}
              onChange={(e) => setDraftToken(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-[#0D1B2A] border border-[#415A77]/60 text-[#F4F1DE] font-mono text-sm focus:outline-none focus:border-[#D4C4A8] focus:ring-1 focus:ring-[#D4C4A8]"
            />
            <small className="text-[11px] text-[#8E9AAF] mt-1.5 block">
              Persisted in this browser until you click Disconnect.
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
            onClick={handleQuickConnect}
            className="w-full py-2.5 px-3 rounded-lg text-xs font-semibold text-[#D4C4A8] bg-[#D4C4A8]/10 hover:bg-[#D4C4A8]/20 border border-dashed border-[#D4C4A8]/50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <KeyIcon className="w-3.5 h-3.5" /> ⚡ 1-Click Connect Local Test Desk
          </button>
        </form>
      </main>
    </div>
  );
}
