import { Check, X } from 'lucide-react';
import type { Task } from '../../../../shared/tasks';
import { cn } from '../../lib/cn';
import { useTasks } from '../../stores/tasks';

const RINGS = {
  low: 'border-faint',
  medium: 'border-accent-ink',
  high: 'border-warning',
  critical: 'border-danger',
};

/** Completes an open task, or returns a finished one to pending. */
export function CompleteToggle({ task }: { task: Task }) {
  const setStatus = useTasks((state) => state.setStatus);
  const done = task.status === 'completed';
  const cancelled = task.status === 'cancelled';
  const label = `${done || cancelled ? 'Reopen' : 'Complete'} ${task.title}`;
  return (
    <button
      type="button"
      aria-label={label}
      title={done || cancelled ? 'Reopen' : 'Complete'}
      onClick={() => void setStatus(task, done || cancelled ? 'pending' : 'completed')}
      className={cn(
        'group/toggle flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors',
        done
          ? 'border-success bg-success text-surface'
          : cancelled
            ? 'border-line-strong bg-raised text-faint'
            : `${RINGS[task.priority]} text-transparent hover:bg-success-soft hover:text-success`,
      )}
    >
      {cancelled ? <X size={12} aria-hidden /> : <Check size={12} strokeWidth={3} aria-hidden />}
    </button>
  );
}
