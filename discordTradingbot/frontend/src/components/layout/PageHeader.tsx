'use client';

import React from 'react';
import { deskTone, toneDotClass } from '../../lib/statusTone';

interface PageHeaderProps {
  title: string;
  subtitle: string;
  statusChip?: string;
  statusState?: string | null;
  actions?: React.ReactNode;
}

export default function PageHeader({ title, subtitle, statusChip, statusState, actions }: PageHeaderProps) {
  const tone = deskTone(statusState);

  return (
    <header className="flex flex-wrap items-start justify-between gap-4 mb-6 sm:mb-8">
      <div className="min-w-0">
        <h1 className="text-3xl font-display font-normal text-[var(--text)] tracking-tight leading-tight">
          {title}
        </h1>
        <p className="text-sm text-[var(--muted)] mt-1.5 max-w-2xl leading-relaxed">{subtitle}</p>
      </div>

      {(statusChip || actions) && (
        <div className="flex flex-wrap items-center gap-3">
          {statusChip && (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)]">
              <span className={`w-2 h-2 rounded-full ${toneDotClass(tone)}`} />
              {statusChip}
            </span>
          )}
          {actions}
        </div>
      )}
    </header>
  );
}
