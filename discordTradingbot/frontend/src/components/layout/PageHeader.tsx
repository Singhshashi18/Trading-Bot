'use client';
import React from 'react';

interface PageHeaderProps {
  title: string;
  subtitle: string;
  statusChip?: string;
  actions?: React.ReactNode;
}

export default function PageHeader({ title, subtitle, statusChip, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 mb-8">
      <div>
        <h1 className="text-3xl font-serif font-normal text-[#FAF9F5] tracking-tight leading-tight">
          {title}
        </h1>
        <p className="text-sm text-[#B5B2A7] mt-1">{subtitle}</p>
      </div>

      {(statusChip || actions) && (
        <div className="flex flex-wrap items-center gap-3">
          {statusChip && (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border border-[#4A4743] bg-[#262523] text-[#FAF9F5]">
              <span className="w-2 h-2 rounded-full bg-[#86C79A]" />
              {statusChip}
            </span>
          )}
          {actions}
        </div>
      )}
    </header>
  );
}

