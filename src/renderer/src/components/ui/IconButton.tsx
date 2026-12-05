import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';
import type { ButtonProps } from './Button';
import { Tooltip } from './Tooltip';

interface IconButtonProps extends Omit<ButtonProps, 'variant' | 'children'> {
  label: string;
  icon: LucideIcon;
}

export function IconButton({ label, icon: Icon, className, ...props }: IconButtonProps) {
  return (
    <Tooltip label={label}>
      <button
        type="button"
        aria-label={label}
        className={cn(
          'inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-ink',
          className,
        )}
        {...props}
      >
        <Icon size={17} strokeWidth={1.75} aria-hidden />
      </button>
    </Tooltip>
  );
}
