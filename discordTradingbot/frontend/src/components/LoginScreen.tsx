'use client';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { LockIcon } from './Icons';

export default function LoginScreen() {
  const { login } = useAuth();
  const [username, setUsername] = useState('deshann');
  const [apiToken, setApiToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(username.trim() || 'deshann', apiToken, rememberMe);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#1F1E1D] flex items-center justify-center p-4">
      <div className="bg-[#262523] border border-[#3B3936] rounded-3xl p-8 sm:p-10 max-w-md w-full shadow-2xl relative">
        <div className="flex items-center justify-between mb-5">
          <div className="w-12 h-12 rounded-2xl bg-[#D97757] text-[#FAF9F5] font-serif font-bold text-2xl flex items-center justify-center shadow-lg">
            D
          </div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border border-[#86C79A]/40 bg-[#86C79A]/10 text-[#86C79A]">
            <span className="w-2 h-2 rounded-full bg-[#86C79A] animate-pulse-subtle" />
            DESK ONLINE
          </span>
        </div>

        <p className="text-[11px] font-semibold text-[#B5B2A7] tracking-wider uppercase">
          DESHANN JACKSON &middot; PRIVATE TRADING DESK
        </p>
        <h1 className="text-2xl font-serif font-semibold text-[#FAF9F5] tracking-tight mt-1 mb-2">
          Sign In to Trading Desk
        </h1>
        <p className="text-xs text-[#B5B2A7] leading-relaxed mb-6">
          Enter your username and API token to unlock the desk. The token must match the server `API_TOKEN`.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#FAF9F5] mb-1.5">
              Username
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. deshann"
              className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-sm text-[#FAF9F5] focus:outline-none focus:border-[#D97757] focus:ring-1 focus:ring-[#D97757]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[#FAF9F5]">
                API Token
              </label>
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className="text-[11px] text-[#B5B2A7] hover:text-[#FAF9F5]"
              >
                {showToken ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              type={showToken ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={apiToken}
              onChange={(e) => setApiToken(e.target.value)}
              placeholder="Paste API_TOKEN from .env"
              className="w-full px-4 py-2.5 rounded-xl bg-[#1F1E1D] border border-[#4A4743] text-sm text-[#FAF9F5] focus:outline-none focus:border-[#D97757] focus:ring-1 focus:ring-[#D97757]"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-[#B5B2A7]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-[#4A4743] bg-[#1F1E1D] text-[#D97757] focus:ring-0"
              />
              <span>Keep me signed in on this station</span>
            </label>
          </div>

          {error ? (
            <p className="text-xs text-[#EE8A7B] bg-[#EE8A7B]/10 border border-[#EE8A7B]/30 rounded-xl px-3 py-2">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 px-4 rounded-xl text-xs font-semibold bg-[#D97757] hover:bg-[#C86B4C] disabled:opacity-60 text-[#1F1E1D] transition-colors shadow-lg flex items-center justify-center gap-2 cursor-pointer mt-2"
          >
            <LockIcon className="w-4 h-4" />
            {busy ? 'Verifying…' : 'Sign In to Trading Desk →'}
          </button>
        </form>

        <p className="text-[11px] text-[#B5B2A7] text-center mt-6 pt-4 border-t border-[#3B3936]/60">
          Personal workstation · API token unlock only
        </p>
      </div>
    </div>
  );
}
