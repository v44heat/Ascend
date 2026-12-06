import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/cn';

const FOCUSABLE =
  'button:not(:disabled), input:not(:disabled), select, textarea, [href], [tabindex]:not([tabindex="-1"])';

/** A modal dialog that traps focus, closes on Escape and returns focus when dismissed. */
export function Dialog({
  label,
  onClose,
  className,
  placement = 'center',
  children,
}: {
  label: string;
  onClose: () => void;
  className?: string;
  placement?: 'center' | 'side';
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const target =
      panel.current?.querySelector<HTMLElement>('[data-autofocus]') ??
      panel.current?.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus();
    return () => opener?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    event.stopPropagation();
    const items = [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    const first = items[0];
    const last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-40 flex bg-black/55',
        placement === 'center' ? 'justify-center px-4 pt-[16vh]' : 'justify-end',
      )}
      onPointerDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={onKeyDown}
        className={cn(
          'w-full overflow-hidden border-line-strong bg-surface shadow-pop',
          placement === 'center'
            ? 'h-fit max-w-md rounded-xl border pop-enter'
            : 'flex h-full max-w-xl flex-col border-l drawer-enter',
          className,
        )}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
