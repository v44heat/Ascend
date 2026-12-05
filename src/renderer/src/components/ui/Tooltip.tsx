import { useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type Side = 'bottom' | 'right';

/** A hover and focus tooltip rendered in a portal so scrolling containers never clip it. */
export function Tooltip({
  label,
  side = 'bottom',
  disabled = false,
  block = false,
  children,
}: {
  label: string;
  side?: Side;
  disabled?: boolean;
  /** Stretch the wrapper to the full width of its container. */
  block?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  const show = (element: HTMLElement) => {
    const box = element.getBoundingClientRect();
    setPosition(
      side === 'right'
        ? { top: box.top + box.height / 2, left: box.right + 8 }
        : {
            top: box.bottom + 8,
            left: Math.min(Math.max(box.left + box.width / 2, 72), window.innerWidth - 72),
          },
    );
  };
  const hide = () => setPosition(null);

  return (
    <span
      className={block ? 'flex w-full [&>button]:w-full' : 'inline-flex'}
      onPointerEnter={(event) => show(event.currentTarget)}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={(event) => {
        if ((event.target as HTMLElement).matches(':focus-visible')) show(event.currentTarget);
      }}
      onBlur={hide}
      aria-describedby={position && !disabled ? id : undefined}
    >
      {children}
      {position &&
        !disabled &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            style={position}
            className={`pointer-events-none fixed z-50 rounded-md border border-line-strong bg-raised px-2 py-1 text-xs whitespace-nowrap text-ink shadow-pop ${
              side === 'right' ? '-translate-y-1/2' : '-translate-x-1/2'
            }`}
          >
            {label}
          </span>,
          document.body,
        )}
    </span>
  );
}
