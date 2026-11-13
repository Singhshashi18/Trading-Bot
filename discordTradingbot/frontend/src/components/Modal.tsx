'use client';
import { useEffect, useRef, type ReactNode } from 'react';

export default function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="bg-[#1B263B] text-[#F4F1DE] border border-[#415A77]/60 rounded-2xl max-w-lg w-[calc(100%-2rem)] p-6 shadow-2xl backdrop:bg-[#0D1B2A]/85 backdrop:backdrop-blur-sm"
    >
      <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-[#415A77]/30">
        <h2 className="text-lg font-bold text-[#F4F1DE] tracking-tight">{title}</h2>
        <button
          onClick={onClose}
          aria-label="Close dialog"
          className="text-[#8E9AAF] hover:text-[#F4F1DE] text-xl font-bold p-1 rounded-lg hover:bg-[#415A77]/20 transition-colors"
        >
          &times;
        </button>
      </div>
      {children}
    </dialog>
  );
}
