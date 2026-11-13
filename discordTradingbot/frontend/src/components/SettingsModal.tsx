'use client';
import { useState } from 'react';
import type { RiskConfig } from '../lib/types';
import Modal from './Modal';
import { SlidersIcon } from './Icons';

export default function SettingsModal({
  config,
  onClose,
  onSave,
  busy,
}: {
  config: RiskConfig;
  onClose: () => void;
  onSave: (c: RiskConfig) => Promise<void>;
  busy: boolean;
}) {
  const [values, setValues] = useState({
    max_position: Number(config.max_position),
    stop_loss: Number(config.stop_loss) * 100,
    daily_loss_limit: Number(config.daily_loss_limit),
    max_positions: config.max_positions,
  });

  const fields = [
    { key: 'max_position', label: 'Maximum position ($)', max: 5000, min: 1, step: 1 },
    { key: 'stop_loss', label: 'Stop loss (%)', max: 15, min: 0.1, step: 0.1 },
    { key: 'daily_loss_limit', label: 'Daily loss limit ($)', max: 1000, min: 1, step: 1 },
    { key: 'max_positions', label: 'Concurrent positions', max: 4, min: 1, step: 1 },
  ] as const;

  return (
    <Modal title="Risk settings" onClose={onClose}>
      <p className="text-sm text-[#8E9AAF] mb-4 leading-relaxed">
        Hard safety limits cannot be relaxed beyond established guardrails ($5k max position, 15% stop loss, -$1,000 daily limit).
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onSave({ ...values, stop_loss: values.stop_loss / 100 });
        }}
        className="space-y-4"
      >
        {fields.map((field) => (
          <label key={field.key} className="block text-xs font-semibold text-[#8E9AAF]">
            <span className="block mb-1.5 text-[#F4F1DE]">{field.label}</span>
            <input
              required
              type="number"
              min={field.min}
              max={field.max}
              step={field.step}
              value={values[field.key]}
              onChange={(e) =>
                setValues({ ...values, [field.key]: Number(e.target.value) })
              }
              className="w-full px-4 py-2 rounded-lg bg-[#0D1B2A] border border-[#415A77]/50 text-[#F4F1DE] font-mono focus:outline-none focus:border-[#D4C4A8] focus:ring-1 focus:ring-[#D4C4A8]"
            />
          </label>
        ))}

        <div className="flex justify-end gap-3 pt-4 border-t border-[#415A77]/30">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#1B263B] hover:bg-[#415A77]/30 text-[#F4F1DE] border border-[#415A77]/50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-[#D4C4A8] hover:bg-[#F4F1DE] text-[#0D1B2A] transition-all shadow-md flex items-center gap-1.5 disabled:opacity-50"
          >
            <SlidersIcon className="w-3.5 h-3.5" />
            {busy ? 'Saving…' : 'Save risk settings'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
