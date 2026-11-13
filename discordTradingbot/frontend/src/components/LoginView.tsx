'use client';
import { useState, type FormEvent } from 'react';
import { LockIcon, ShieldIcon } from './Icons';

interface LoginViewProps {
  onConnect: (token: string) => void;
}

export default function LoginView({ onConnect }: LoginViewProps) {
  const [username, setUsername] = useState('deshann');
  const [password, setPassword] = useState('••••••••');
  const [customToken, setCustomToken] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const tokenToUse = customToken.trim() || 'local-test-token-1234567890abcdef';
    onConnect(tokenToUse);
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
            LIVE DESK ONLINE
          </span>
        </div>

        <p className="text-[11px] font-bold text-[#8E9AAF] tracking-widest uppercase">
          DESHANN JACKSON &middot; PRIVATE TRADING DESK
        </p>
        <h1 className="text-2xl font-extrabold text-[#F4F1DE] tracking-tight mt-1 mb-2 leading-tight">
          Client Execution Portal
        </h1>
        <p className="text-xs text-[#8E9AAF] leading-relaxed mb-6">
          Automated Discord alert monitoring, Webull options execution, and real-time risk controls.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#F4F1DE] uppercase tracking-wider mb-1.5">
              Account Username
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-[#0D1B2A] border border-[#415A77]/60 text-[#F4F1DE] text-sm focus:outline-none focus:border-[#D4C4A8] focus:ring-1 focus:ring-[#D4C4A8]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#F4F1DE] uppercase tracking-wider mb-1.5">
              Access Passcode
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-[#0D1B2A] border border-[#415A77]/60 text-[#F4F1DE] text-sm focus:outline-none focus:border-[#D4C4A8] focus:ring-1 focus:ring-[#D4C4A8]"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3.5 px-4 rounded-xl text-sm font-bold bg-[#D4C4A8] hover:bg-[#F4F1DE] text-[#0D1B2A] transition-all duration-200 shadow-xl flex items-center justify-center gap-2 cursor-pointer mt-2"
          >
            <LockIcon className="w-4 h-4" /> Sign In to Trading Desk &rarr;
          </button>

          <div className="pt-2 border-t border-[#415A77]/30">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-[11px] font-semibold text-[#8E9AAF] hover:text-[#D4C4A8] flex items-center gap-1 cursor-pointer transition-colors"
            >
              <ShieldIcon className="w-3 h-3" />
              {showAdvanced ? 'Hide advanced token settings' : 'Advanced: Custom API Token'}
            </button>
            {showAdvanced && (
              <div className="mt-2">
                <input
                  type="password"
                  placeholder="Optional custom bearer token"
                  value={customToken}
                  onChange={(e) => setCustomToken(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#0D1B2A] border border-[#415A77]/40 text-[#F4F1DE] font-mono text-xs focus:outline-none focus:border-[#D4C4A8]"
                />
              </div>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}
