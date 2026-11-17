'use client';

import Link from 'next/link';

export default function EmptyState({
  title,
  body,
  actionHref,
  actionLabel,
}: {
  title: string;
  body: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="py-12 px-6 text-center">
      <div className="mx-auto mb-4 h-10 w-10 rounded-xl border border-[var(--border)] bg-[var(--surface-inset)] flex items-center justify-center">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
      </div>
      <h3 className="text-sm font-medium text-[var(--text)] mb-1">{title}</h3>
      <p className="text-xs text-[var(--muted)] max-w-sm mx-auto leading-relaxed">{body}</p>
      {actionHref && actionLabel ? (
        <Link
          href={actionHref}
          className="inline-flex mt-4 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[rgba(217,119,87,0.22)] desk-focus"
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}
