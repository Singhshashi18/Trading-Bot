'use client';

import { useUiPrefs } from '../../context/UiPrefsContext';

export default function ToastHost() {
  const { toasts, dismissToast } = useUiPrefs();
  if (!toasts.length) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-[80] flex flex-col gap-2 max-w-sm w-[min(100vw-2rem,22rem)]"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const tone =
          t.kind === 'error'
            ? 'border-[rgba(238,138,123,0.45)] bg-[var(--loss-bg)] text-[var(--loss-text)]'
            : t.kind === 'info'
              ? 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]'
              : 'border-[rgba(134,199,154,0.4)] bg-[var(--gain-bg)] text-[var(--gain-text)]';
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => dismissToast(t.id)}
            className={`animate-toast-in text-left rounded-[var(--radius-sm)] border px-3.5 py-2.5 text-xs font-medium shadow-[var(--shadow-2)] desk-focus ${tone}`}
          >
            {t.message}
          </button>
        );
      })}
    </div>
  );
}
