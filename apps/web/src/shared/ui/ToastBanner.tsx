import { CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  readonly id: number;
  readonly text: string;
  readonly tone: 'success' | 'info' | 'error';
}

interface ToastBannerProps {
  readonly toast: ToastMessage | null;
  readonly onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) {
    return null;
  }

  const accentColor =
    toast.tone === 'success'
      ? 'var(--accent-emerald)'
      : toast.tone === 'error'
        ? 'var(--accent-vermilion)'
        : 'var(--accent-brass)';

  return (
    <div role="status" aria-live="polite" className="fixed right-4 bottom-4 z-50 max-w-sm">
      <div className="editorial-card flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs font-bold">
        {toast.tone === 'success' ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
        ) : (
          <Info className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
        )}
        <span className="leading-snug" style={{ color: 'var(--ink-primary)' }}>
          {toast.text}
        </span>
        <button
          type="button"
          aria-label="关闭通知"
          onClick={onDismiss}
          className="ml-1 rounded p-0.5 opacity-70 hover:opacity-100"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
