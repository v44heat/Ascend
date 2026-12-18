import { BellRing, CalendarClock, Flag, Milestone, Repeat, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useHabitView } from '../../stores/habitView';
import { useNavigation } from '../../stores/navigation';
import { useProjectView } from '../../stores/projectView';
import { useTaskView } from '../../stores/taskView';
import { useCalendar } from '../../stores/calendar';
import type { CalendarEvent, EventKind } from './events';
import { useBlocks } from '../../stores/blocks';
import { BLOCK_MIME, nudgeBlock, shiftBlockDays, shiftDeadline, TASK_MIME } from './reschedule';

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
  block: {
    label: 'Planned time',
    icon: CalendarClock,
    chip: 'border-accent-ink bg-raised text-ink',
    swatch: 'bg-accent-ink',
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
  const moved = useCalendar((state) => state.moved === event.taskId && event.kind === 'deadline');
  const movable = event.kind === 'deadline' && event.taskId !== null && !event.done;
  const planned = event.kind === 'block' && event.taskId !== null;
  const style = KIND_STYLES[event.kind];
  const Icon = style.icon;
  const overdue = event.overdue && (event.kind === 'deadline' || event.kind === 'milestone');
  const range = event.end && event.time ? `${event.time}–${event.end}` : event.time;
  const detail = [style.label, range, event.done ? 'completed' : overdue ? 'overdue' : null]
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
      data-event={event.id}
      draggable={movable || planned}
      onDragStart={(drag) => {
        if (!event.taskId) return;
        if (planned) drag.dataTransfer.setData(BLOCK_MIME, event.taskId);
        else drag.dataTransfer.setData(TASK_MIME, event.taskId);
        drag.dataTransfer.setData('text/plain', event.title);
        drag.dataTransfer.effectAllowed = 'move';
      }}
      onKeyDown={(key) => {
        if (planned && event.taskId) {
          const taskId = event.taskId;
          if (key.key === 'Delete' && !key.altKey && !key.ctrlKey && !key.metaKey) {
            key.preventDefault();
            void useBlocks.getState().unplan(taskId);
            return;
          }
          if (!key.altKey || key.ctrlKey || key.metaKey) return;
          const move = {
            ArrowUp: () => nudgeBlock(taskId, -30),
            ArrowDown: () => nudgeBlock(taskId, 30),
            ArrowLeft: () => shiftBlockDays(taskId, -1),
            ArrowRight: () => shiftBlockDays(taskId, 1),
          }[key.key];
          if (!move) return;
          key.preventDefault();
          void move().then(() =>
            requestAnimationFrame(() =>
              document.querySelector<HTMLElement>(`[data-event="block:${taskId}"]`)?.focus(),
            ),
          );
          return;
        }
        if (!movable || !event.taskId || !key.altKey || key.ctrlKey || key.metaKey) return;
        const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[key.key];
        if (!days) return;
        key.preventDefault();
        void shiftDeadline(event.taskId, days);
      }}
      aria-keyshortcuts={
        movable || planned
          ? `Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown${planned ? ' Delete' : ''}`
          : undefined
      }
      aria-label={`${event.title}. ${detail}${movable ? '. Press Alt with an arrow key to move it.' : ''}${planned ? '. Press Alt with an arrow key to move it, or Delete to remove it.' : ''}`}
      title={`${event.title} · ${detail}`}
      className={cn(
        'flex h-6 w-full min-w-0 items-center gap-1 rounded-md border-l-2 px-1.5 text-left text-xs transition-[filter] hover:brightness-110',
        overdue ? 'border-danger bg-danger-soft text-danger' : style.chip,
        event.done && 'opacity-60',
        (movable || planned) && 'cursor-grab active:cursor-grabbing',
        moved && 'chip-moved',
      )}
    >
      <Icon size={11} aria-hidden className="shrink-0" />
      {showTime && range && <span className="shrink-0 tabular-nums">{range}</span>}
      <span className={cn('truncate', event.done && 'line-through')}>{event.title}</span>
    </button>
  );
}
