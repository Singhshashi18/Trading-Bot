'use client';
import {useEffect, useRef, type ReactNode} from 'react';
export default function Modal({title, children, onClose}: {title: string; children: ReactNode; onClose: () => void}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => {dialog?.close();}; }, []);
  return <dialog ref={ref} aria-label={title} onCancel={e => {e.preventDefault(); onClose();}}><div className="modal-heading"><h2>{title}</h2><button onClick={onClose} aria-label="Close dialog">×</button></div>{children}</dialog>;
}
