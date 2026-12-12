import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToasts, type Toast } from '../../stores/toasts';

const ICONS = {
  success: <CircleCheck size={17} className="text-success" aria-hidden />,
  error: <CircleAlert size={17} className="text-danger" aria-hidden />,
  info: <Info size={17} className="text-accent-ink" aria-hidden />,
};

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = useToasts((state) => state.dismiss);
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Play the exit animation, then remove the message.
  const close = () => {
    setLeaving(true);
    window.setTimeout(() => dismiss(toast.id), 160);
  };

  // Errors stay until dismissed; other messages leave on their own unless being read.
  useEffect(() => {
    if (paused || toast.tone === 'error') return;
    const timer = window.setTimeout(
      () => {
        setLeaving(true);
        window.setTimeout(() => dismiss(toast.id), 160);
      },
      toast.action ? 8000 : 4000,
    );
    return () => window.clearTimeout(timer);
  }, [paused, toast, dismiss]);

  return (
    <div
      role={toast.tone === 'error' ? 'alert' : 'status'}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      className="pointer-events-auto flex w-80 items-start gap-3 rounded-xl border border-line-strong bg-surface p-3 shadow-pop"
      data-leaving={leaving || undefined}
      style={{
        animation: `${leaving ? 'toast-exit 160ms ease-in forwards' : 'pop-enter 160ms ease-out'}`,
      }}
    >
      <span className="mt-0.5">{ICONS[toast.tone]}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">
          {toast.title}
          {toast.count > 1 && (
            <span className="ml-2 rounded-full bg-raised px-1.5 py-0.5 text-xs text-muted tabular-nums">
              ×{toast.count}
            </span>
          )}
        </p>
        {toast.detail && <p className="mt-0.5 text-[13px] text-muted">{toast.detail}</p>}
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              close();
              toast.action?.run();
            }}
            className="mt-1 text-[13px] font-semibold text-accent-ink hover:underline"
          >
            {toast.action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label="Dismiss message"
        onClick={close}
        className="rounded p-0.5 text-faint hover:text-ink"
      >
        <X size={14} aria-hidden />
      </button>
    </div>
  );
}

export function Toaster() {
  const toasts = useToasts((state) => state.toasts);
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
