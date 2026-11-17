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
    <div className="min-h-screen relative flex items-center justify-center p-4 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(900px 480px at 18% 20%, rgba(217,119,87,0.18), transparent 55%), radial-gradient(700px 420px at 82% 70%, rgba(134,199,154,0.08), transparent 50%), linear-gradient(160deg, #121110 0%, #1a1918 45%, #1f1b18 100%)',
        }}
      />
      <div className="relative w-full max-w-md animate-toast-in">
        <div className="mb-8 text-center sm:text-left">
          <p className="font-display text-4xl sm:text-5xl tracking-tight text-[var(--text)] mb-2">Alert Desk</p>
          <p className="text-sm text-[var(--muted)] leading-relaxed max-w-sm">
            Private options automation for Deshann Jackson — unlock with your station token.
          </p>
        </div>

        <div className="panel-elevated border border-[var(--border)] p-7 sm:p-8">
          <div className="flex items-center justify-between mb-6">
            <div className="w-11 h-11 rounded-2xl bg-[var(--accent)] text-[var(--text)] font-display font-bold text-xl flex items-center justify-center shadow-[var(--shadow-1)]">
              D
            </div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-semibold border border-[rgba(134,199,154,0.35)] bg-[rgba(134,199,154,0.1)] text-[var(--gain-text)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--gain)] animate-pulse-subtle" />
              Desk online
            </span>
          </div>

          <h1 className="text-xl font-display font-medium text-[var(--text)] tracking-tight mb-1">Sign in</h1>
          <p className="text-xs text-[var(--muted)] mb-6 leading-relaxed">
            Username plus API token that matches the server <span className="font-mono">API_TOKEN</span>.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text)] mb-1.5">Username</label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. deshann"
                className="desk-focus w-full px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-inset)] border border-[var(--border-strong)] text-sm text-[var(--text)] focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[var(--text)]">API token</label>
                <button
                  type="button"
                  onClick={() => setShowToken(!showToken)}
                  className="text-[11px] text-[var(--muted)] hover:text-[var(--text)]"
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
                placeholder="Enter the API token here"
                className="desk-focus w-full px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-inset)] border border-[var(--border-strong)] text-sm text-[var(--text)] font-mono focus:border-[var(--accent)]"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer text-xs text-[var(--muted)]">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-[var(--border-strong)] bg-[var(--surface-inset)] text-[var(--accent)] focus:ring-0"
              />
              <span>Keep me signed in on this station</span>
            </label>

            {error ? (
              <p className="text-xs text-[var(--loss-text)] bg-[var(--loss-bg)] border border-[rgba(238,138,123,0.35)] rounded-[var(--radius-sm)] px-3 py-2">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="desk-focus w-full py-3 px-4 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-[#1f1e1d] transition-colors flex items-center justify-center gap-2 mt-1"
            >
              <LockIcon className="w-4 h-4" />
              {busy ? 'Verifying…' : 'Unlock desk'}
            </button>
          </form>
        </div>

        <p className="text-[11px] text-[var(--muted)] text-center mt-5">Personal workstation · token unlock only</p>
      </div>
    </div>
  );
}
