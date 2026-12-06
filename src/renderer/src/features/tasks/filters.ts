import { addDays, dateFromKey, toDateKey, toTimeKey } from '../../../../shared/dates';
import { PRIORITIES, type Priority, type Task, type TaskStatus } from '../../../../shared/tasks';

export type SmartView = 'open' | 'today' | 'upcoming' | 'overdue' | 'completed' | 'all';
export type SortKey = 'due' | 'newest' | 'oldest' | 'priority';

export interface TaskFilters {
  view: SmartView;
  query: string;
  status: TaskStatus | 'any';
  priority: Priority | 'any';
  /** A category id, or `any`, or `none` for uncategorised tasks. */
  category: string;
  sort: SortKey;
}

export const DEFAULT_FILTERS: TaskFilters = {
  view: 'open',
  query: '',
  status: 'any',
  priority: 'any',
  category: 'any',
  sort: 'due',
};

export const isOpen = (task: Task) => task.status === 'pending' || task.status === 'in_progress';

/** A timed task is overdue once its time passes; an untimed one once its day has ended. */
export function isOverdue(task: Task, now: Date): boolean {
  if (!isOpen(task) || !task.dueDate) return false;
  const today = toDateKey(now);
  if (task.dueDate !== today) return task.dueDate < today;
  return task.dueTime !== null && task.dueTime < toTimeKey(now);
}

export const isDueToday = (task: Task, now: Date) =>
  isOpen(task) && task.dueDate === toDateKey(now);

export const isUpcoming = (task: Task, now: Date) =>
  isOpen(task) && task.dueDate !== null && task.dueDate > toDateKey(now);

export function matchesView(task: Task, view: SmartView, now: Date): boolean {
  switch (view) {
    case 'open':
      return isOpen(task);
    case 'today':
      return isDueToday(task, now);
    case 'upcoming':
      return isUpcoming(task, now);
    case 'overdue':
      return isOverdue(task, now);
    case 'completed':
      return task.status === 'completed';
    case 'all':
      return true;
  }
}

/** Search and attribute filters, shared by the list and the board. */
export function matchesAttributes(task: Task, filters: TaskFilters): boolean {
  if (filters.priority !== 'any' && task.priority !== filters.priority) return false;
  if (filters.category === 'none' && task.categoryId !== null) return false;
  if (!['any', 'none'].includes(filters.category) && task.categoryId !== filters.category) {
    return false;
  }
  const words = filters.query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = [task.title, task.description, ...task.subtasks.map((subtask) => subtask.title)]
    .join('\n')
    .toLocaleLowerCase();
  return words.every((word) => text.includes(word));
}

const rank = (priority: Priority) => PRIORITIES.indexOf(priority);
// Undated tasks sort last; on one day, timed tasks come before all-day ones.
const dueKey = (task: Task) => `${task.dueDate ?? '9999-99-99'} ${task.dueTime ?? '99:99'}`;

export const COMPARATORS: Record<SortKey, (a: Task, b: Task) => number> = {
  due: (a, b) => dueKey(a).localeCompare(dueKey(b)) || rank(b.priority) - rank(a.priority),
  priority: (a, b) => rank(b.priority) - rank(a.priority) || dueKey(a).localeCompare(dueKey(b)),
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  oldest: (a, b) => a.createdAt.localeCompare(b.createdAt),
};

export function listTasks(tasks: Task[], filters: TaskFilters, now: Date): Task[] {
  return tasks
    .filter(
      (task) =>
        matchesView(task, filters.view, now) &&
        (filters.status === 'any' || task.status === filters.status) &&
        matchesAttributes(task, filters),
    )
    .sort(COMPARATORS[filters.sort]);
}

export interface DueLabel {
  text: string;
  tone: 'neutral' | 'warning' | 'danger';
}

export function dueLabel(task: Task, now: Date): DueLabel | null {
  if (!task.dueDate) return null;
  const today = toDateKey(now);
  const date = dateFromKey(task.dueDate);
  const day =
    task.dueDate === today
      ? 'Today'
      : task.dueDate === addDays(today, 1)
        ? 'Tomorrow'
        : task.dueDate === addDays(today, -1)
          ? 'Yesterday'
          : date.toLocaleDateString(undefined, {
              day: 'numeric',
              month: 'short',
              ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
            });
  const text = task.dueTime ? `${day}, ${task.dueTime}` : day;
  if (!isOpen(task)) return { text, tone: 'neutral' };
  if (isOverdue(task, now)) return { text, tone: 'danger' };
  // Amber for anything due today or tomorrow.
  return { text, tone: task.dueDate <= addDays(today, 1) ? 'warning' : 'neutral' };
}

/** Completions per local day for the seven days ending today. */
export function weeklyCompletions(completions: string[], now: Date) {
  const today = toDateKey(now);
  const days = Array.from({ length: 7 }, (_, index) => ({
    date: addDays(today, index - 6),
    count: 0,
  }));
  for (const timestamp of completions) {
    const day = days.find((candidate) => candidate.date === toDateKey(new Date(timestamp)));
    if (day) day.count++;
  }
  return days;
}
