import { AlertTriangle } from 'lucide-react';

import { cn } from '@/components';

export interface ConfirmDialogProps {
  cancelLabel?: string;
  confirmLabel?: string;
  description: string;
  onCancel: () => void;
  onConfirm: () => void;
  open: boolean;
  title: string;
  tone?: 'default' | 'danger';
}

export const ConfirmDialog = ({
  cancelLabel = 'Cancel',
  confirmLabel = 'Confirm',
  description,
  onCancel,
  onConfirm,
  open,
  title,
  tone = 'default',
}: ConfirmDialogProps) => {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center px-4 py-6">
      <button
        type="button"
        aria-label="Close confirmation dialog"
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <div className="sf-canvas-panel relative z-[141] w-full max-w-[420px] rounded-[24px] border border-white/[0.08] bg-[color:var(--sf-panel)] p-5 shadow-[0_28px_120px_-40px_rgba(0,0,0,0.65)]">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border',
              tone === 'danger'
                ? 'border-rose-400/25 bg-rose-500/12 text-rose-200'
                : 'border-white/[0.08] bg-white/[0.05] text-[color:var(--sf-accent)]',
            )}
          >
            <AlertTriangle className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-[1.05rem] font-semibold tracking-tight text-foreground">{title}</h3>
            <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center rounded-[12px] border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-foreground transition hover:border-white/[0.14] hover:bg-white/[0.06]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={cn(
              'inline-flex items-center justify-center rounded-[12px] border px-3.5 py-2 text-sm font-semibold transition',
              tone === 'danger'
                ? 'border-rose-400/28 bg-rose-500/14 text-rose-100 hover:bg-rose-500/18'
                : 'border-[color:var(--sf-accent)] bg-[color:var(--sf-accent-soft)] text-foreground hover:brightness-[1.04]',
            )}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
