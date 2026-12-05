import { cn } from '../../lib/cn';

export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-5 w-9 shrink-0 rounded-full border transition-colors',
        checked ? 'border-accent bg-accent' : 'border-line-strong bg-raised',
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 left-0.5 size-3.5 rounded-full transition-transform',
          checked ? 'translate-x-4 bg-white' : 'bg-muted',
        )}
      />
    </button>
  );
}
