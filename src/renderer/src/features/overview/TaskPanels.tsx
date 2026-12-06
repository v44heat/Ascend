import { CalendarClock, History, ListChecks } from 'lucide-react';
import { addDays, dateFromKey, toDateKey } from '../../../../shared/dates';
import type { Task } from '../../../../shared/tasks';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { cn } from '../../lib/cn';
import { useNavigation } from '../../stores/navigation';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { CompleteToggle } from '../tasks/CompleteToggle';
import {
  COMPARATORS,
  isDueToday,
  isOpen,
  isOverdue,
  isUpcoming,
  weeklyCompletions,
  type SmartView,
} from '../tasks/filters';
import { ACTION_LABELS, formatTimestamp } from '../tasks/labels';
import { TaskMeta } from '../tasks/TaskMeta';

const PANEL_LIMIT = 6;

export function TaskStats({ now }: { now: Date }) {
  const tasks = useTasks((state) => state.tasks);
  const completions = useTasks((state) => state.activity.completions);
  const setFilters = useTaskView((state) => state.setFilters);
  const clearFilters = useTaskView((state) => state.clearFilters);
  const navigate = useNavigation((state) => state.navigate);
  const completedToday = weeklyCompletions(completions, now).at(-1)?.count ?? 0;
  const overdue = tasks.filter((task) => isOverdue(task, now)).length;

  const stats: { label: string; value: number; view: SmartView; tone?: string }[] = [
    { label: 'Due today', value: tasks.filter((t) => isDueToday(t, now)).length, view: 'today' },
    { label: 'Completed today', value: completedToday, view: 'completed', tone: 'text-success' },
    { label: 'Open', value: tasks.filter(isOpen).length, view: 'open' },
    { label: 'Overdue', value: overdue, view: 'overdue', ...(overdue && { tone: 'text-danger' }) },
  ];

  const show = (view: SmartView) => {
    clearFilters();
    setFilters({ view, status: 'any' });
    navigate('tasks');
  };

  return (
    <ul
      aria-label="Task summary"
      className="grid grid-cols-4 divide-x divide-line rounded-xl border border-line bg-surface"
    >
      {stats.map((stat) => (
        <li key={stat.label}>
          <button
            type="button"
            onClick={() => show(stat.view)}
            className="flex w-full flex-col items-start px-5 py-3 transition-colors hover:bg-raised"
          >
            <span className={cn('font-display text-2xl font-semibold tabular-nums', stat.tone)}>
              {stat.value}
            </span>
            <span className="text-[13px] text-muted">{stat.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function CompactList({ tasks, now }: { tasks: Task[]; now: Date }) {
  const openEditor = useTaskView((state) => state.openEditor);
  const categories = useTasks((state) => state.categories);
  return (
    <ul className="divide-y divide-line">
      {tasks.map((task) => (
        <li key={task.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
          <span className="mt-0.5">
            <CompleteToggle task={task} />
          </span>
          <button
            type="button"
            onClick={() => openEditor(task.id)}
            className="flex min-w-0 flex-1 flex-col items-start gap-1 rounded text-left"
          >
            <span className="max-w-full truncate font-medium">{task.title}</span>
            <TaskMeta
              task={task}
              category={categories.find((category) => category.id === task.categoryId)}
              now={now}
            />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PriorityPanel({ now, className }: { now: Date; className?: string }) {
  const tasks = useTasks((state) => state.tasks);
  const openEditor = useTaskView((state) => state.openEditor);
  const priorities = tasks
    .filter(
      (task) => isDueToday(task, now) || isOverdue(task, now) || task.status === 'in_progress',
    )
    .sort(COMPARATORS.priority);
  return (
    <Card
      title="Today’s priorities"
      description="Overdue, due today and in progress"
      className={className ?? ''}
    >
      {priorities.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title={tasks.length === 0 ? 'No tasks yet' : 'Nothing pressing today'}
          action={<Button onClick={() => openEditor(null)}>Add a task</Button>}
        >
          Tasks that are due today, overdue or under way are listed here.
        </EmptyState>
      ) : (
        <>
          <CompactList tasks={priorities.slice(0, PANEL_LIMIT)} now={now} />
          {priorities.length > PANEL_LIMIT && (
            <p className="mt-3 text-xs text-muted">
              {priorities.length - PANEL_LIMIT} more in My Tasks
            </p>
          )}
        </>
      )}
    </Card>
  );
}

export function DeadlinePanel({ now }: { now: Date }) {
  const tasks = useTasks((state) => state.tasks);
  const horizon = addDays(toDateKey(now), 14);
  const upcoming = tasks
    .filter((task) => isUpcoming(task, now) && task.dueDate! <= horizon)
    .sort(COMPARATORS.due);
  return (
    <Card title="Upcoming deadlines" description="The next 14 days">
      {upcoming.length === 0 ? (
        <EmptyState icon={CalendarClock} title="No deadlines ahead">
          Tasks due after today appear here.
        </EmptyState>
      ) : (
        <CompactList tasks={upcoming.slice(0, PANEL_LIMIT)} now={now} />
      )}
    </Card>
  );
}

export function WeeklyPanel({ now, className }: { now: Date; className?: string }) {
  const completions = useTasks((state) => state.activity.completions);
  const days = weeklyCompletions(completions, now);
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const peak = Math.max(1, ...days.map((day) => day.count));
  return (
    <Card
      title="Weekly completion"
      description={`${total} ${total === 1 ? 'task' : 'tasks'} completed in the last 7 days`}
      className={className ?? ''}
    >
      <ol className="flex h-36 items-stretch gap-3">
        {days.map((day) => {
          const date = dateFromKey(day.date);
          return (
            <li key={day.date} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs text-muted tabular-nums">{day.count}</span>
              <span className="flex w-full max-w-12 flex-1 items-end rounded-md bg-raised">
                <span
                  className="w-full rounded-md bg-accent"
                  style={{ height: `${(day.count / peak) * 100}%` }}
                />
              </span>
              <span className="text-xs text-muted">
                <span aria-hidden>{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                <span className="sr-only">
                  {date.toLocaleDateString(undefined, { weekday: 'long' })}: {day.count} completed
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

export function ActivityPanel({ className }: { className?: string }) {
  const recent = useTasks((state) => state.activity.recent);
  return (
    <Card title="Recent activity" className={className ?? ''}>
      {recent.length === 0 ? (
        <EmptyState icon={History} title="Nothing yet">
          Changes to your tasks are recorded here.
        </EmptyState>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {recent.map((entry) => (
            <li key={entry.id} className="text-[13px]">
              <p className="truncate">
                <span className="text-muted">{ACTION_LABELS[entry.action]}</span> {entry.title}
              </p>
              <time dateTime={entry.occurredAt} className="text-xs text-faint">
                {formatTimestamp(entry.occurredAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
