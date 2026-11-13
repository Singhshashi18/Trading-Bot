'use client';
type Props = {total: number; offset: number; limit: number; loading: boolean; onPage: (offset: number) => void; onRefresh: () => void};
export default function Pagination({total, offset, limit, loading, onPage, onRefresh}: Props) {
  return <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs text-[#B5B2A7] border-t border-[#3B3936]">
    <span aria-live="polite">{total ? `${offset + 1}–${Math.min(offset + limit, total)} of ${total}` : '0 records'} · Page {Math.floor(offset / limit) + 1}</span>
    <div className="flex gap-3">
      <button disabled={loading || offset === 0} onClick={() => onPage(Math.max(0, offset - limit))} className="disabled:opacity-40">Previous</button>
      <button disabled={loading || offset + limit >= total} onClick={() => onPage(offset + limit)} className="disabled:opacity-40">Next</button>
      <button disabled={loading} onClick={onRefresh} className="disabled:opacity-40">Refresh</button>
    </div>
  </nav>;
}
