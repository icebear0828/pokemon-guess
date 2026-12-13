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

  const Icon = toast.tone === 'success' ? CheckCircle2 : Info;
  return (
    <div role="status" className="toast-pill" data-tone={toast.tone}>
      <Icon size={17} aria-hidden="true" />
      <span>{toast.text}</span>
      <button onClick={onDismiss} aria-label="关闭消息">
        <X size={16} />
      </button>
    </div>
  );
}
