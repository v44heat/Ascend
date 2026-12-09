import { BellRing, Flag, Milestone, Repeat, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useHabitView } from '../../stores/habitView';
import { useNavigation } from '../../stores/navigation';
import { useProjectView } from '../../stores/projectView';
import { useTaskView } from '../../stores/taskView';
import type { CalendarEvent, EventKind } from './events';

export const KIND_STYLES: Record<
  EventKind,
  { label: string; icon: LucideIcon; chip: string; swatch: string }
> = {
  deadline: {
    label: 'Deadline',
    icon: Flag,
    chip: 'border-accent bg-accent-soft text-accent-ink',
    swatch: 'bg-accent',
  },
  reminder: {
    label: 'Reminder',
    icon: BellRing,
    chip: 'border-warning bg-warning-soft text-warning',
    swatch: 'bg-warning',
  },
  milestone: {
    label: 'Milestone',
    icon: Milestone,
    chip: 'border-success bg-success-soft text-success',
    swatch: 'bg-success',
  },
  habit: {
    label: 'Habit',
    icon: Repeat,
    chip: 'border-line-strong bg-raised text-muted',
    swatch: 'bg-muted',
  },
};

/** One event on the calendar. Selecting it opens the task or project behind it. */
export function EventChip({
  event,
  showTime = true,
}: {
  event: CalendarEvent;
  showTime?: boolean;
}) {
  const openEditor = useTaskView((state) => state.openEditor);
  const openProject = useProjectView((state) => state.open);
  const openHabit = useHabitView((state) => state.open);
  const navigate = useNavigation((state) => state.navigate);
  const style = KIND_STYLES[event.kind];
  const Icon = style.icon;
  const overdue = event.overdue && (event.kind === 'deadline' || event.kind === 'milestone');
  const detail = [style.label, event.time, event.done ? 'completed' : overdue ? 'overdue' : null]
    .filter(Boolean)
    .join(', ');

  return (
    <button
      type="button"
      onClick={() => {
        if (event.taskId) return openEditor(event.taskId);
        if (event.habitId) {
          openHabit(event.habitId);
          navigate('habits');
          return;
        }
        if (event.projectId) {
          openProject(event.projectId, event.milestoneId ?? undefined);
          navigate('projects');
        }
      }}
      aria-label={`${event.title}. ${detail}`}
      title={`${event.title} · ${detail}`}
      className={cn(
        'flex h-6 w-full min-w-0 items-center gap-1 rounded-md border-l-2 px-1.5 text-left text-xs transition-[filter] hover:brightness-110',
        overdue ? 'border-danger bg-danger-soft text-danger' : style.chip,
        event.done && 'opacity-60',
      )}
    >
      <Icon size={11} aria-hidden className="shrink-0" />
      {showTime && event.time && <span className="shrink-0 tabular-nums">{event.time}</span>}
      <span className={cn('truncate', event.done && 'line-through')}>{event.title}</span>
    </button>
  );
}
