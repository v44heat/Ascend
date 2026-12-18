import {
  addDays,
  addMonths,
  dateFromKey,
  dayOfMonth,
  toDateKey,
  toTimeKey,
} from '../../../../shared/dates';
import type { TaskBlock } from '../../../../shared/blocks';
import { blockEnd } from '../../../../shared/blocks';
import { isScheduled } from '../../../../shared/habit-stats';
import type { Habit, HabitLog } from '../../../../shared/habits';
import type { Project } from '../../../../shared/projects';
import type { Task } from '../../../../shared/tasks';
import { isOpen, isOverdue } from '../tasks/filters';

export type EventKind = 'deadline' | 'block' | 'reminder' | 'milestone' | 'habit';

export interface CalendarEvent {
  id: string;
  kind: EventKind;
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** Local HH:MM, or null for an all-day event. */
  time: string | null;
  /** Only planned time has an end (HH:MM, or 24:00). */
  end: string | null;
  title: string;
  /** The task behind the event. `null` for a milestone. */
  taskId: string | null;
  /** For a milestone: its project and itself. */
  projectId: string | null;
  milestoneId: string | null;
  /** For a habit day: the habit. */
  habitId: string | null;
  done: boolean;
  overdue: boolean;
}

const KIND_ORDER: Record<EventKind, number> = {
  deadline: 0,
  block: 1,
  reminder: 2,
  milestone: 3,
  habit: 4,
};

/**
 * Everything that sits on a date: the deadlines of tasks, and the reminders still waiting to go
 * off or be dealt with. Cancelled tasks are left off.
 */
export function buildEvents(
  tasks: Task[],
  now: Date,
  projects: readonly Project[] = [],
  habitData: HabitEventSource | null = null,
  blocks: readonly TaskBlock[] = [],
): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const task of tasks) {
    if (task.status === 'cancelled') continue;
    if (task.dueDate) {
      events.push({
        id: `deadline:${task.id}`,
        kind: 'deadline',
        date: task.dueDate,
        time: task.dueTime,
        end: null,
        title: task.title,
        taskId: task.id,
        projectId: null,
        milestoneId: null,
        habitId: null,
        done: task.status === 'completed',
        overdue: isOverdue(task, now),
      });
    }
    if (!isOpen(task)) continue;
    for (const reminder of task.reminders) {
      if (reminder.status === 'dismissed') continue;
      const moment = new Date(reminder.fireAt);
      events.push({
        id: `reminder:${reminder.id}`,
        kind: 'reminder',
        date: toDateKey(moment),
        time: toTimeKey(moment),
        end: null,
        title: task.title,
        taskId: task.id,
        projectId: null,
        milestoneId: null,
        habitId: null,
        done: false,
        overdue: false,
      });
    }
  }
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  for (const block of blocks) {
    const task = taskById.get(block.taskId);
    if (!task || !isOpen(task)) continue;
    events.push({
      id: `block:${task.id}`,
      kind: 'block',
      date: block.date,
      time: block.start,
      end: blockEnd(block),
      title: task.title,
      taskId: task.id,
      projectId: null,
      milestoneId: null,
      habitId: null,
      done: false,
      overdue: false,
    });
  }
  const today = toDateKey(now);
  for (const project of projects) {
    if (project.archived) continue;
    for (const milestone of project.milestones) {
      if (!milestone.dueDate) continue;
      const done = milestone.completedAt !== null;
      events.push({
        id: `milestone:${milestone.id}`,
        kind: 'milestone',
        date: milestone.dueDate,
        time: null,
        end: null,
        title: milestone.title,
        taskId: null,
        projectId: project.id,
        milestoneId: milestone.id,
        habitId: null,
        done,
        overdue: !done && milestone.dueDate < today,
      });
    }
  }
  if (habitData) events.push(...habitEvents(habitData));
  return events;
}

export interface HabitEventSource {
  habits: readonly Habit[];
  logs: readonly HabitLog[];
  /** The days on screen, both included. Habits repeat forever, so only these are built. */
  from: string;
  to: string;
}

/**
 * A habit appears on each day it is scheduled. A day with no check-in is an ordinary event, not an
 * overdue one: a missed habit is never treated as a failed task. A times-a-week habit has no fixed
 * days, so it appears on the days it was checked off.
 */
function habitEvents({ habits, logs, from, to }: HabitEventSource): CalendarEvent[] {
  const status = new Map(logs.map((log) => [`${log.habitId}:${log.date}`, log.status]));
  const events: CalendarEvent[] = [];
  for (const habit of habits) {
    if (habit.archived) continue;
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const logged = status.get(`${habit.id}:${date}`);
      const scheduled = isScheduled(habit, date);
      if (logged === 'skipped') continue;
      if (!scheduled && logged !== 'done') continue;
      events.push({
        id: `habit:${habit.id}:${date}`,
        kind: 'habit',
        date,
        time: null,
        end: null,
        title: habit.name,
        taskId: null,
        projectId: null,
        milestoneId: null,
        habitId: habit.id,
        done: logged === 'done',
        overdue: false,
      });
    }
  }
  return events;
}

/** The first and last day of the grid on screen. */
export function visibleRange(view: CalendarView, anchor: string): { from: string; to: string } {
  if (view === 'day') return { from: anchor, to: anchor };
  if (view === 'week') {
    const days = weekOf(anchor);
    return { from: days[0] ?? anchor, to: days[6] ?? anchor };
  }
  const grid = monthGrid(anchor);
  return { from: grid[0]?.[0] ?? anchor, to: grid[5]?.[6] ?? anchor };
}

export function compareEvents(a: CalendarEvent, b: CalendarEvent): number {
  // All-day events come first, then by time, then deadlines before reminders.
  if (a.time !== b.time) {
    if (a.time === null) return -1;
    if (b.time === null) return 1;
    return a.time < b.time ? -1 : 1;
  }
  return KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.title.localeCompare(b.title);
}

/**
 * The events a crowded cell has room for. Open deadlines come first, then reminders, milestones
 * and habits, but what is shown stays in day order, so a habit with no time never pushes a
 * deadline behind "more".
 */
export function pickVisible(events: CalendarEvent[], limit: number): CalendarEvent[] {
  if (events.length <= limit) return events;
  const chosen = new Set(
    [...events]
      .sort((a, b) => Number(a.done) - Number(b.done) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
      .slice(0, limit),
  );
  return events.filter((event) => chosen.has(event));
}

export function groupByDate(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const groups = new Map<string, CalendarEvent[]>();
  for (const event of [...events].sort(compareEvents)) {
    const day = groups.get(event.date);
    if (day) day.push(event);
    else groups.set(event.date, [event]);
  }
  return groups;
}

// ---- Dates ----

export type CalendarView = 'month' | 'week' | 'day';

/** Weeks start on Monday, as in Kenya and under ISO 8601. */
export const WEEK_STARTS_ON = 1;

const weekdayIndex = (key: string) => dateFromKey(key).getDay();

export function startOfWeek(key: string): string {
  const behind = (weekdayIndex(key) - WEEK_STARTS_ON + 7) % 7;
  return addDays(key, -behind);
}

export function weekOf(key: string): string[] {
  const start = startOfWeek(key);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

/** Six whole weeks, so the grid keeps one height from month to month. */
export function monthGrid(key: string): string[][] {
  const first = `${key.slice(0, 7)}-01`;
  const start = startOfWeek(first);
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => addDays(start, week * 7 + day)),
  );
}

export const isSameMonth = (a: string, b: string) => a.slice(0, 7) === b.slice(0, 7);

export function shiftAnchor(view: CalendarView, key: string, direction: 1 | -1): string {
  if (view === 'month') return addMonths(key, direction, dayOfMonth(key));
  return addDays(key, view === 'week' ? 7 * direction : direction);
}

export function describePeriod(view: CalendarView, key: string): string {
  const date = dateFromKey(key);
  if (view === 'month') {
    return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }
  if (view === 'day') {
    return date.toLocaleDateString(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  const days = weekOf(key);
  const first = dateFromKey(days[0] ?? key);
  const last = dateFromKey(days[6] ?? key);
  const sameMonth = first.getMonth() === last.getMonth();
  const start = first.toLocaleDateString(undefined, {
    day: 'numeric',
    ...(sameMonth ? {} : { month: 'short' }),
  });
  const end = last.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `${start} – ${end}`;
}

export const weekdayName = (key: string, width: 'short' | 'long' = 'short') =>
  dateFromKey(key).toLocaleDateString(undefined, { weekday: width });

/** A day in words for screen readers, for example "Sunday, 6 December 2026". */
export const longDate = (key: string) =>
  dateFromKey(key).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
