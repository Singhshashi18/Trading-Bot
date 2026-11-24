'use client';

import { useUiPrefs, type ToastKind } from '../../context/UiPrefsContext';

const KIND_LABEL: Record<ToastKind, string> = {
  ok: 'Done',
  error: 'Failed',
  info: 'Notice',
};

export default function ToastHost() {
  const { toasts, dismissToast } = useUiPrefs();
  if (!toasts.length) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-[80] flex flex-col gap-2.5 max-w-sm w-[min(100vw-2rem,24rem)]"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const tone =
          t.kind === 'error'
            ? 'border-[rgba(238,138,123,0.5)] bg-[var(--loss-bg)] text-[var(--loss-text)]'
            : t.kind === 'info'
              ? 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]'
              : 'border-[rgba(134,199,154,0.45)] bg-[var(--gain-bg)] text-[var(--gain-text)]';
        const badge =
          t.kind === 'error'
            ? 'bg-[rgba(238,138,123,0.22)] text-[var(--loss-text)]'
            : t.kind === 'info'
              ? 'bg-[var(--surface)] text-[var(--muted-strong)]'
              : 'bg-[rgba(134,199,154,0.2)] text-[var(--gain-text)]';
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => dismissToast(t.id)}
            className={`animate-toast-in text-left rounded-[var(--radius-sm)] border px-3.5 py-3 shadow-[var(--shadow-2)] desk-focus cursor-pointer hover:brightness-110 ${tone}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badge}`}>
                    {KIND_LABEL[t.kind]}
                  </span>
                  {t.title ? (
                    <span className="text-xs font-semibold text-[var(--text)] truncate">{t.title}</span>
                  ) : null}
                </div>
                <p className="text-xs font-medium leading-snug opacity-95">{t.message}</p>
              </div>
              <span className="shrink-0 text-[10px] font-semibold opacity-60 mt-0.5">Dismiss</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
