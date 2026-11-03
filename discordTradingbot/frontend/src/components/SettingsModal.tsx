'use client';
import {useState} from 'react';
import type {RiskConfig} from '../lib/types';
import Modal from './Modal';
export default function SettingsModal({config, onClose, onSave, busy}: {config: RiskConfig; onClose: () => void; onSave: (c: RiskConfig) => Promise<void>; busy: boolean}) {
  const [values, setValues] = useState({max_position: Number(config.max_position), stop_loss: Number(config.stop_loss) * 100, daily_loss_limit: Number(config.daily_loss_limit), max_positions: config.max_positions});
  const fields = [{key: 'max_position', label: 'Maximum position ($)', max: 5000, min: 1, step: 1}, {key: 'stop_loss', label: 'Stop loss (%)', max: 15, min: .1, step: .1}, {key: 'daily_loss_limit', label: 'Daily loss limit ($)', max: 1000, min: 1, step: 1}, {key: 'max_positions', label: 'Concurrent positions', max: 4, min: 1, step: 1}] as const;
  return <Modal title="Risk settings" onClose={onClose}><p>Hard limits cannot be raised. New settings apply immediately; existing protective stops can only tighten.</p><form onSubmit={e => {e.preventDefault(); void onSave({...values, stop_loss: values.stop_loss / 100});}}>{fields.map(field => <label key={field.key}>{field.label}<input required type="number" min={field.min} max={field.max} step={field.step} value={values[field.key]} onChange={e => setValues({...values, [field.key]: Number(e.target.value)})}/></label>)}<div className="modal-actions"><button type="button" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save risk settings'}</button></div></form></Modal>;
}
