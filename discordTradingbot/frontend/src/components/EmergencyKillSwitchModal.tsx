'use client';
import {useState} from 'react';
import Modal from './Modal';
export default function EmergencyKillSwitchModal({onClose, onConfirm, busy}: {onClose: () => void; onConfirm: () => Promise<void>; busy: boolean}) {
  const [confirmation, setConfirmation] = useState('');
  return <Modal title="Stop and liquidate account" onClose={onClose}><p>This cancels open orders and submits exits for all option positions. Orders can remain unfilled if the market is unavailable. Entries stay locked after this action.</p><label htmlFor="liquidate">Type LIQUIDATE to continue</label><input id="liquidate" autoComplete="off" value={confirmation} onChange={e => setConfirmation(e.target.value)}/><div className="modal-actions"><button onClick={onClose} disabled={busy}>Keep monitoring</button><button className="danger" disabled={busy || confirmation !== 'LIQUIDATE'} onClick={() => void onConfirm()}>{busy ? 'Submitting exits…' : 'Confirm emergency stop'}</button></div></Modal>;
}
