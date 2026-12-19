'use client';
import { ReactNode, useEffect } from 'react';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', h); return () => removeEventListener('keydown', h); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="card max-h-[90vh] w-full overflow-auto p-5 sm:max-w-lg" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-base font-semibold">{title}</h2>
          <button className="btn" onClick={onClose} aria-label="Close">Close</button></div>
        {children}
      </div>
    </div>
  );
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="mb-3 block text-sm"><span className="mb-1 block text-mute">{label}</span>{children}</label>
);
export const Loading = () => <div className="p-6 text-sm text-mute" role="status">Loading…</div>;
export const ErrorBox = ({ msg, retry }: { msg: string; retry?: () => void }) => (
  <div className="card m-4 p-4 text-sm"><p className="text-danger">{msg}</p>{retry && <button className="btn mt-3" onClick={retry}>Try again</button>}</div>
);
export const Empty = ({ title, hint }: { title: string; hint?: string }) => (
  <div className="p-8 text-center"><p className="font-medium">{title}</p>{hint && <p className="mt-1 text-sm text-mute">{hint}</p>}</div>
);
export const StatusDot = ({ name, color }: { name: string; color: string }) => (
  <span className="inline-flex items-center gap-1.5 text-sm"><span className="h-2 w-2 rounded-full" style={{ background: color }} />{name}</span>
);
