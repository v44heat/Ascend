import { useCallback, useRef, useState, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { useDismiss } from '../../lib/useDismiss';

/** A panel anchored under its trigger. Escape returns focus to the trigger. */
export function Popover({
  trigger,
  label,
  className,
  children,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  label: string;
  className?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);
  const dismiss = useCallback((reason: 'escape' | 'outside') => {
    setOpen(false);
    if (reason === 'escape') container.current?.querySelector('button')?.focus();
  }, []);
  useDismiss(open, container, dismiss);

  return (
    <div
      ref={container}
      className="relative"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      {trigger({ open, toggle: () => setOpen((value) => !value) })}
      {open && (
        <div
          role="dialog"
          aria-label={label}
          className={cn(
            'absolute top-full right-0 z-30 mt-2 rounded-xl border border-line-strong bg-surface shadow-pop pop-enter',
            className,
          )}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}
