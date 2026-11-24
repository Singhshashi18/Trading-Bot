'use client';

import type { ReactNode, ButtonHTMLAttributes } from 'react';

type Tone = 'default' | 'danger' | 'accent';

const toneClass: Record<Tone, string> = {
  default:
    'border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]',
  danger:
    'border-[rgba(238,138,123,0.35)] text-[var(--loss-text)] hover:bg-[var(--loss-bg)]',
  accent:
    'border-[rgba(217,119,87,0.35)] text-[var(--accent)] hover:bg-[var(--accent-soft)]',
};

export default function IconButton({
  label,
  tone = 'default',
  children,
  className = '',
  ...rest
}: {
  label: string;
  tone?: Tone;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={`desk-focus cursor-pointer inline-flex items-center justify-center h-8 w-8 rounded-[var(--radius-sm)] border transition-colors disabled:opacity-40 disabled:cursor-not-allowed hover:-translate-y-px ${toneClass[tone]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
