'use client';
import { useState } from 'react';
import Modal from './Modal';
import { AlertTriangleIcon } from './Icons';

export default function EmergencyKillSwitchModal({
  onClose,
  onConfirm,
  busy,
}: {
  onClose: () => void;
  onConfirm: () => Promise<void>;
  busy: boolean;
}) {
  const [confirmation, setConfirmation] = useState('');

  return (
    <Modal title="Stop and liquidate account" onClose={onClose}>
      <p className="text-sm text-[#8E9AAF] mb-4 leading-relaxed">
        This cancels all resting orders and submits market exits for all open option positions.
        Entries will remain locked until manually cleared.
      </p>

      <label htmlFor="liquidate" className="block text-xs font-bold text-[#FB7185] uppercase tracking-wider mb-2">
        Type LIQUIDATE to continue
      </label>
      <input
        id="liquidate"
        autoComplete="off"
        value={confirmation}
        onChange={(e) => setConfirmation(e.target.value)}
        placeholder="LIQUIDATE"
        className="w-full px-4 py-2.5 rounded-lg bg-[#0D1B2A] border border-[#E63946]/50 text-[#F4F1DE] font-mono font-bold tracking-wider focus:outline-none focus:border-[#E63946] focus:ring-1 focus:ring-[#E63946] mb-6"
      />

      <div className="flex justify-end gap-3 pt-3 border-t border-[#415A77]/30">
        <button
          onClick={onClose}
          disabled={busy}
          className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#1B263B] hover:bg-[#415A77]/30 text-[#F4F1DE] border border-[#415A77]/50 transition-colors disabled:opacity-50"
        >
          Keep monitoring
        </button>
        <button
          disabled={busy || confirmation !== 'LIQUIDATE'}
          onClick={() => void onConfirm()}
          className="px-4 py-2 rounded-lg text-xs font-bold bg-[#E63946] hover:bg-[#B91C1C] text-white border border-[#E63946] transition-all shadow-md flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <AlertTriangleIcon className="w-3.5 h-3.5" />
          {busy ? 'Submitting exits…' : 'Confirm emergency stop'}
        </button>
      </div>
    </Modal>
  );
}
