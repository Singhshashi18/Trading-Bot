'use client';

type Props = {
  total: number;
  offset: number;
  limit: number;
  loading: boolean;
  onPage: (offset: number) => void;
  onRefresh: () => void;
};

function pageWindow(current: number, totalPages: number): number[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const start = Math.max(1, Math.min(current - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

export default function Pagination({ total, offset, limit, loading, onPage, onRefresh }: Props) {
  const safeLimit = Math.max(1, limit || 20);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const current = Math.min(totalPages, Math.floor(offset / safeLimit) + 1);
  const from = total ? offset + 1 : 0;
  const to = total ? Math.min(offset + safeLimit, total) : 0;
  const pages = pageWindow(current, totalPages);

  const go = (page: number) => onPage(Math.max(0, (page - 1) * safeLimit));

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs text-[#B5B2A7] border-t border-[#3B3936] bg-[#1E1D1B]/40"
    >
      <div className="space-y-0.5" aria-live="polite">
        <p className="text-[#FAF9F5] font-medium">
          {total ? `${from}–${to} of ${total}` : '0 records'}
        </p>
        <p>
          Page {current} of {totalPages}
          {loading ? ' · Updating…' : ''}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={loading || current <= 1}
          onClick={() => go(1)}
          className="px-2.5 py-1.5 rounded-lg border border-[#3B3936] hover:bg-[#2F2D2A] disabled:opacity-40 disabled:hover:bg-transparent"
          title="First page"
        >
          «
        </button>
        <button
          type="button"
          disabled={loading || current <= 1}
          onClick={() => onPage(Math.max(0, offset - safeLimit))}
          className="px-3 py-1.5 rounded-lg border border-[#3B3936] hover:bg-[#2F2D2A] disabled:opacity-40 disabled:hover:bg-transparent"
        >
          Previous
        </button>

        {pages[0] > 1 ? <span className="px-1 text-[#4A4743]">…</span> : null}
        {pages.map((page) => (
          <button
            key={page}
            type="button"
            disabled={loading}
            aria-current={page === current ? 'page' : undefined}
            onClick={() => go(page)}
            className={`min-w-8 px-2.5 py-1.5 rounded-lg border transition-colors disabled:opacity-40 ${
              page === current
                ? 'border-[#D97757] bg-[#D97757] text-[#1F1E1D] font-semibold'
                : 'border-[#3B3936] hover:bg-[#2F2D2A] text-[#FAF9F5]'
            }`}
          >
            {page}
          </button>
        ))}
        {pages[pages.length - 1] < totalPages ? <span className="px-1 text-[#4A4743]">…</span> : null}

        <button
          type="button"
          disabled={loading || current >= totalPages || total === 0}
          onClick={() => onPage(offset + safeLimit)}
          className="px-3 py-1.5 rounded-lg border border-[#3B3936] hover:bg-[#2F2D2A] disabled:opacity-40 disabled:hover:bg-transparent"
        >
          Next
        </button>
        <button
          type="button"
          disabled={loading || current >= totalPages || total === 0}
          onClick={() => go(totalPages)}
          className="px-2.5 py-1.5 rounded-lg border border-[#3B3936] hover:bg-[#2F2D2A] disabled:opacity-40 disabled:hover:bg-transparent"
          title="Last page"
        >
          »
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="ml-1 px-3 py-1.5 rounded-lg border border-[#4A4743] text-[#FAF9F5] hover:bg-[#2F2D2A] disabled:opacity-40"
        >
          Refresh
        </button>
      </div>
    </nav>
  );
}
