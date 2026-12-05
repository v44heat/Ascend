import { useId, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

/** A titled surface. The title also labels the region for assistive technology. */
export function Card({
  title,
  description,
  aside,
  className,
  children,
}: {
  title: string;
  description?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex flex-col rounded-xl border border-line bg-surface shadow-card',
        className,
      )}
    >
      <header className="flex items-start justify-between gap-4 px-5 pt-4">
        <div>
          <h2 id={id} className="font-display text-[15px] font-semibold">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
        </div>
        {aside}
      </header>
      <div className="flex-1 px-5 pt-3 pb-5">{children}</div>
    </section>
  );
}
