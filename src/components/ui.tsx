import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { CarClass } from '../lib/classes';

/** Class label. Every class looks the same: a plain outlined tag, no color per class. */
export function ClassBadge({ cls, size = 'sm' }: { cls: CarClass; size?: 'sm' | 'lg' }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-sm border border-chrome/35 font-bold uppercase leading-none tracking-wide text-chrome ${
        size === 'lg' ? 'px-2 py-1 text-[0.8em]' : 'px-1.5 py-0.5 text-[10px]'
      }`}
    >
      {cls}
    </span>
  );
}

export function Modal({
  title,
  onClose,
  children,
  tone = 'default',
  wide = false,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  tone?: 'default' | 'danger';
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-label={typeof title === 'string' ? title : undefined}
        className={`relative z-10 flex max-h-[92dvh] w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} flex-col overflow-hidden rounded-t-xl border bg-panel sm:rounded-xl ${
          tone === 'danger' ? 'border-red/50' : 'border-line'
        }`}
      >
        <div className="flex items-center justify-between border-b border-line bg-panel-2 px-4 py-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="-m-2 p-2 text-muted hover:text-white">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };
  return (
    <Modal title={title} onClose={busy ? () => {} : onClose} tone={danger ? 'danger' : 'default'}>
      <div className="space-y-4">
        <div className="text-sm text-chrome">{message}</div>
        {error && <ErrorText>{error}</ErrorText>}
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onClose} disabled={busy} className={btn('ghost')}>
            Cancel
          </button>
          <button onClick={run} disabled={busy} className={btn(danger ? 'danger' : 'primary')}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <p className="rounded border border-red/40 bg-red/10 px-3 py-2 text-sm font-semibold text-red-bright">{children}</p>;
}

export function btn(kind: 'primary' | 'ghost' | 'danger' | 'subtle' = 'primary', size: 'md' | 'lg' | 'sm' = 'md'): string {
  const sizes = { sm: 'h-9 px-3 text-xs', md: 'h-11 px-4 text-sm', lg: 'h-14 px-5 text-base' };
  const kinds = {
    primary: 'bg-red text-white hover:bg-red-bright active:bg-red-deep',
    danger: 'bg-red-deep text-white border border-red hover:bg-red',
    ghost: 'border border-line text-chrome hover:border-chrome hover:text-white',
    subtle: 'bg-panel-2 text-chrome hover:bg-line',
  };
  return `inline-flex select-none items-center justify-center gap-2 rounded-lg font-bold uppercase tracking-wider transition-colors disabled:opacity-40 ${sizes[size]} ${kinds[kind]}`;
}

export const inputClass =
  'h-12 w-full rounded-lg border border-line bg-bg px-3 text-base text-white placeholder:text-subtle focus:border-red focus:outline-none';

export function errorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/permission|insufficient/i.test(msg)) return 'Not allowed. Your sign-in may have expired, or the event is finalized.';
  return msg;
}

export function downloadFile(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
