'use client';

import { useEffect, type ReactNode } from 'react';

export default function DeskModal({
  title,
  children,
  onClose,
  footer,
  wide,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <button className="absolute inset-0 bg-black/65 backdrop-blur-[2px]" aria-label="Close dialog" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative panel-elevated border border-[var(--border)] w-full ${wide ? 'max-w-xl' : 'max-w-md'} animate-toast-in`}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border)]">
          <h2 className="text-lg font-display font-medium text-[var(--text)] tracking-tight">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="desk-focus text-[var(--muted)] hover:text-[var(--text)] text-xl leading-none px-1"
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <div className="px-5 py-4 text-sm text-[var(--muted)] leading-relaxed">{children}</div>
        {footer ? (
          <div className="px-5 py-3 border-t border-[var(--border)] flex flex-wrap justify-end gap-2">{footer}</div>
        ) : null}
      </div>
    </div>
  );
}
