'use client';
import { useEffect, useState } from 'react';
import { authHeaders } from '../lib/auth';
import { explainAlertReason } from '../lib/alertReason';
import StatusChip from './shared/StatusChip';

type Step = { at: string; stage: string; title: string; detail: string; ok: boolean };
type Timeline = {
  alert: { id: string; raw_text: string; status: string; note: string; understood_as?: string };
  steps: Step[];
};

export default function AlertTimeline({
  alertId,
  token,
  onClose,
}: {
  alertId: string;
  token: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<Timeline | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/alerts/${alertId}/timeline`, { headers: authHeaders(token), cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error(`Timeline failed (HTTP ${r.status})`);
        return r.json();
      })
      .then((json) => {
        if (active) {
          setData(json);
          setError('');
        }
      })
      .catch((e) => active && setError(e instanceof Error ? e.message : 'Failed to load timeline'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [alertId, token]);

  const reason = data ? explainAlertReason(data.alert.note, data.alert.status) : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <button className="flex-1 cursor-default" aria-label="Close timeline" onClick={onClose} />
      <aside className="w-full max-w-md h-full bg-[#1F1E1D] border-l border-[#3B3936] p-5 overflow-y-auto shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-[#B5B2A7]">Trade timeline</p>
            <h2 className="text-lg font-serif text-[#FAF9F5]">Alert path</h2>
          </div>
          <button onClick={onClose} className="text-xs text-[#B5B2A7] hover:text-[#FAF9F5]">
            Close
          </button>
        </div>

        {loading && <p className="text-xs text-[#B5B2A7]">Loading timeline…</p>}
        {error && (
          <p role="alert" className="text-xs text-[#EE8A7B]">
            {error}
          </p>
        )}

        {data && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#3B3936] bg-[#262523] p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <StatusChip status={data.alert.status} />
                {reason && <span className="text-[10px] text-[#B5B2A7]">{reason.title}</span>}
              </div>
              <p className="text-sm font-semibold text-[#FAF9F5] break-words">{data.alert.raw_text}</p>
              {data.alert.understood_as && (
                <p className="text-xs text-[#B5B2A7] mt-2">Understood: {data.alert.understood_as}</p>
              )}
            </div>

            <ol className="space-y-3">
              {data.steps.map((step, idx) => (
                <li key={`${step.stage}-${idx}`} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      className={`w-2.5 h-2.5 rounded-full mt-1.5 ${step.ok ? 'bg-[#86C79A]' : 'bg-[#EE8A7B]'}`}
                    />
                    {idx < data.steps.length - 1 && <span className="flex-1 w-px bg-[#3B3936] my-1" />}
                  </div>
                  <div className="pb-3 min-w-0">
                    <p className="text-xs font-semibold text-[#FAF9F5]">{step.title}</p>
                    <p className="text-[11px] text-[#B5B2A7] break-words">{step.detail}</p>
                    <p className="text-[10px] text-[#9C998D] mt-1 font-mono">
                      {new Date(step.at).toLocaleString()}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </aside>
    </div>
  );
}
