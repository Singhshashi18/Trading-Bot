'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUiPrefs } from '../context/UiPrefsContext';

type Command = {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
};

export default function CommandPalette({
  open,
  onClose,
  onPause,
  onEmergency,
}: {
  open: boolean;
  onClose: () => void;
  onPause?: () => void;
  onEmergency?: () => void;
}) {
  const router = useRouter();
  const { toggleDensity, density } = useUiPrefs();
  const [query, setQuery] = useState('');

  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => {
      router.push(href);
      onClose();
    };
    return [
      { id: 'cockpit', label: 'Go to Cockpit', hint: 'Home', run: go('/') },
      { id: 'alerts', label: 'Go to Discord Alerts', run: go('/alerts') },
      { id: 'positions', label: 'Go to Positions', run: go('/positions') },
      { id: 'orders', label: 'Go to Orders', run: go('/orders') },
      { id: 'history', label: 'Go to History', run: go('/history') },
      { id: 'risk', label: 'Go to Risk and limits', run: go('/risk') },
      { id: 'concentration', label: 'Go to Concentration', run: go('/concentration') },
      { id: 'health', label: 'Go to Health', run: go('/health') },
      { id: 'sources', label: 'Go to Sources', run: go('/sources') },
      { id: 'settings', label: 'Go to Settings', run: go('/settings') },
      {
        id: 'density',
        label: density === 'compact' ? 'Use comfortable density' : 'Use compact density',
        hint: 'Layout',
        run: () => {
          toggleDensity();
          onClose();
        },
      },
      ...(onPause
        ? [
            {
              id: 'pause',
              label: 'Toggle pause / resume automation',
              hint: 'Control',
              run: () => {
                onPause();
                onClose();
              },
            },
          ]
        : []),
      ...(onEmergency
        ? [
            {
              id: 'kill',
              label: 'Open emergency stop',
              hint: 'Control',
              run: () => {
                onEmergency();
                onClose();
              },
            },
          ]
        : []),
    ];
  }, [router, onClose, onPause, onEmergency, toggleDensity, density]);

  const filtered = commands.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return c.label.toLowerCase().includes(q) || (c.hint || '').toLowerCase().includes(q);
  });

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center pt-[12vh] px-4">
      <button className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" aria-label="Close command palette" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="relative w-full max-w-lg panel-elevated border border-[var(--border)] overflow-hidden animate-toast-in"
      >
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Jump or run a command…"
          className="w-full px-4 py-3.5 bg-[var(--surface-inset)] text-sm text-[var(--text)] placeholder:text-[var(--muted)] border-b border-[var(--border)] outline-none"
        />
        <ul className="max-h-72 overflow-y-auto py-1">
          {filtered.map((cmd) => (
            <li key={cmd.id}>
              <button
                type="button"
                onClick={cmd.run}
                className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left text-sm text-[var(--text)] hover:bg-[var(--surface-2)] desk-focus"
              >
                <span>{cmd.label}</span>
                {cmd.hint ? <span className="text-[10px] text-[var(--muted)]">{cmd.hint}</span> : null}
              </button>
            </li>
          ))}
          {!filtered.length && (
            <li className="px-4 py-6 text-center text-xs text-[var(--muted)]">No matching commands</li>
          )}
        </ul>
        <div className="px-4 py-2 border-t border-[var(--border)] text-[10px] text-[var(--muted)] flex justify-between">
          <span>Esc to close</span>
          <span>⌘K / Ctrl K</span>
        </div>
      </div>
    </div>
  );
}
