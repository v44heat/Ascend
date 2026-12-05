import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-4 py-2 text-center">
      <span className="flex size-9 items-center justify-center rounded-full bg-raised text-muted">
        <Icon size={18} strokeWidth={1.75} aria-hidden />
      </span>
      <p className="mt-2 font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-[13px] text-muted">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
