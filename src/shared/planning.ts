/**
 * What to do today, and what slipped this week. Everything here is pure, so the same rules are
 * used by the screens and by the tests, and nothing is stored: the plan is worked out from the
 * tasks, planned time, habits and reminders each time it is shown.
 */
import { blockEnd, overlaps, toMinutes, type TaskBlock } from './blocks';
import { addDays, daysBetween, toDateKey, toTimeKey } from './dates';
import { logsByDate, periodStats, todayStatus, type PeriodStats } from './habit-stats';
import type { Habit, HabitLog } from './habits';
import type { Priority, Task } from './tasks';

export interface PlanMilestone {
  id: string;
  projectId: string;
  title: string;
  dueDate: string;
  done: boolean;
}

export interface PlanInput {
  tasks: readonly Task[];
  blocks: readonly TaskBlock[];
  habits: readonly Habit[];
  logs: readonly HabitLog[];
  milestones: readonly PlanMilestone[];
}

const isOpen = (task: Task) => task.status === 'pending' || task.status === 'in_progress';

const PRIORITY_WEIGHT: Record<Priority, number> = { low: 0, medium: 4, high: 8, critical: 14 };

export type Tone = 'danger' | 'warning' | 'neutral';

// ---------------------------------------------------------------------------------------------
// Today
// ---------------------------------------------------------------------------------------------

export interface Suggestion {
  task: Task;
  /** Higher means sooner. Shown to nobody; it only decides the order. */
  score: number;
  /** One short sentence on why the task is here. */
  reason: string;
  tone: Tone;
  /** The time already set aside for it today, if any. */
  block: TaskBlock | null;
}

export interface TimelineItem {
  id: string;
  kind: 'block' | 'deadline' | 'reminder';
  /** Local HH:MM. */
  time: string;
  /** Only a planned block has an end. */
  end: string | null;
  title: string;
  taskId: string;
  done: boolean;
  /** Another planned block shares part of this one's time. */
  clashes: boolean;
}

export interface TodayPlan {
  date: string;
  suggestions: Suggestion[];
  overdueCount: number;
  /** Open tasks due today. */
  dueTodayCount: number;
  /** Tasks finished today. */
  doneToday: number;
  /** Habits that still need a check-in today. */
  habitsDue: Habit[];
  habitsDoneCount: number;
  timeline: TimelineItem[];
  /** The first thing on the timeline that has not finished yet. */
  next: TimelineItem | null;
  milestones: PlanMilestone[];
}

const dueKey = (task: Task) => `${task.dueDate ?? '9999-99-99'} ${task.dueTime ?? '99:99'}`;

/** The score and reason that put a task on today's list, or null when it does not belong. */
function assess(
  task: Task,
  block: TaskBlock | null,
  today: string,
  nowTime: string,
): { score: number; reason: string; tone: Tone } | null {
  const priority = PRIORITY_WEIGHT[task.priority];
  const days = task.dueDate ? daysBetween(today, task.dueDate) : null;
  const planned = block !== null && block.date === today ? block : null;

  if (days !== null && days < 0) {
    const late = -days;
    return {
      score: 50 + Math.min(late, 14) + priority,
      reason: late === 1 ? 'Overdue since yesterday' : `Overdue by ${late} days`,
      tone: 'danger',
    };
  }
  if (days === 0) {
    const passed = task.dueTime !== null && task.dueTime < nowTime;
    const soon =
      task.dueTime !== null && !passed && toMinutes(task.dueTime) - toMinutes(nowTime) <= 180;
    const score = 30 + priority + (soon ? 5 : 0) + (passed ? 20 : 0);
    if (passed) return { score, reason: `Was due at ${task.dueTime}`, tone: 'danger' };
    if (planned) {
      return { score, reason: `Planned ${planned.start}–${blockEnd(planned)}`, tone: 'neutral' };
    }
    return {
      score,
      reason: task.dueTime ? `Due at ${task.dueTime}` : 'Due today',
      tone: 'warning',
    };
  }
  if (planned) {
    return {
      score: 25 + priority,
      reason: `Planned ${planned.start}–${blockEnd(planned)}`,
      tone: 'neutral',
    };
  }
  if (days !== null && days <= 2 && (task.priority === 'high' || task.priority === 'critical')) {
    return {
      score: 12 + priority,
      reason: `${task.priority === 'critical' ? 'Critical' : 'High priority'}, due ${days === 1 ? 'tomorrow' : 'in 2 days'}`,
      tone: 'neutral',
    };
  }
  return null;
}

/** Tasks for today in the order to do them, most pressing first. */
export function suggestOrder(
  tasks: readonly Task[],
  blocks: readonly TaskBlock[],
  now: Date,
): Suggestion[] {
  const today = toDateKey(now);
  const nowTime = toTimeKey(now);
  const blockOf = new Map(blocks.map((block) => [block.taskId, block]));
  const suggestions: Suggestion[] = [];
  for (const task of tasks) {
    if (!isOpen(task)) continue;
    const block = blockOf.get(task.id) ?? null;
    const verdict = assess(task, block, today, nowTime);
    if (verdict) suggestions.push({ task, block, ...verdict });
  }
  return suggestions.sort(
    (a, b) =>
      b.score - a.score ||
      dueKey(a.task).localeCompare(dueKey(b.task)) ||
      a.task.title.localeCompare(b.task.title),
  );
}

export function buildToday(input: PlanInput, now: Date): TodayPlan {
  const today = toDateKey(now);
  const nowTime = toTimeKey(now);
  const blocksToday = input.blocks.filter((block) => block.date === today);
  const taskOf = new Map(input.tasks.map((task) => [task.id, task]));

  const timeline: TimelineItem[] = [];
  for (const block of blocksToday) {
    const task = taskOf.get(block.taskId);
    if (!task || task.status === 'cancelled') continue;
    timeline.push({
      id: `block:${task.id}`,
      kind: 'block',
      time: block.start,
      end: blockEnd(block),
      title: task.title,
      taskId: task.id,
      done: task.status === 'completed',
      clashes: blocksToday.some(
        (other) =>
          other.taskId !== block.taskId && taskOf.has(other.taskId) && overlaps(block, other),
      ),
    });
  }
  for (const task of input.tasks) {
    if (task.status === 'cancelled') continue;
    if (task.dueDate === today && task.dueTime) {
      timeline.push({
        id: `deadline:${task.id}`,
        kind: 'deadline',
        time: task.dueTime,
        end: null,
        title: task.title,
        taskId: task.id,
        done: task.status === 'completed',
        clashes: false,
      });
    }
    if (!isOpen(task)) continue;
    for (const reminder of task.reminders) {
      if (reminder.status === 'dismissed') continue;
      const moment = new Date(reminder.fireAt);
      if (toDateKey(moment) !== today) continue;
      timeline.push({
        id: `reminder:${reminder.id}`,
        kind: 'reminder',
        time: toTimeKey(moment),
        end: null,
        title: task.title,
        taskId: task.id,
        done: false,
        clashes: false,
      });
    }
  }
  const order = { block: 0, deadline: 1, reminder: 2 } as const;
  timeline.sort(
    (a, b) =>
      a.time.localeCompare(b.time) ||
      order[a.kind] - order[b.kind] ||
      a.title.localeCompare(b.title),
  );

  const habitsDue: Habit[] = [];
  let habitsDoneCount = 0;
  for (const habit of input.habits) {
    if (habit.archived) continue;
    const status = todayStatus(habit, logsByDate(input.logs, habit.id), today);
    if (status.due) habitsDue.push(habit);
    else if (status.state === 'done') habitsDoneCount += 1;
  }

  const open = input.tasks.filter(isOpen);
  return {
    date: today,
    suggestions: suggestOrder(input.tasks, input.blocks, now),
    overdueCount: open.filter((task) => task.dueDate !== null && task.dueDate < today).length,
    dueTodayCount: open.filter((task) => task.dueDate === today).length,
    doneToday: input.tasks.filter(
      (task) =>
        task.status === 'completed' &&
        task.completedAt !== null &&
        toDateKey(new Date(task.completedAt)) === today,
    ).length,
    habitsDue,
    habitsDoneCount,
    timeline,
    next: timeline.find((item) => !item.done && (item.end ?? item.time) > nowTime) ?? null,
    milestones: input.milestones.filter(
      (milestone) => !milestone.done && milestone.dueDate <= today,
    ),
  };
}

/** A greeting for the time of day. */
export function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

// ---------------------------------------------------------------------------------------------
// Weekly review
// ---------------------------------------------------------------------------------------------

export interface SlippedTask {
  task: Task;
  /** Whole days past the deadline. */
  daysLate: number;
}

export interface MissedBlock {
  task: Task;
  block: TaskBlock;
}

export interface HabitWeek {
  habit: Habit;
  stats: PeriodStats;
}

export interface UpcomingDay {
  date: string;
  /** Open tasks due that day. */
  due: Task[];
  /** Of those, the ones with no planned time yet. */
  unplanned: Task[];
  milestones: PlanMilestone[];
}

export interface Review {
  /** The seven days ending today. */
  from: string;
  to: string;
  completed: number;
  created: number;
  /** Open tasks whose deadline passed, oldest first. */
  slipped: SlippedTask[];
  /** Time planned on a day that has passed for a task still open. */
  missedBlocks: MissedBlock[];
  habits: HabitWeek[];
  /** The week ahead, tomorrow first. Only days with something on them. */
  upcoming: UpcomingDay[];
}

export function buildReview(input: PlanInput, now: Date): Review {
  const to = toDateKey(now);
  const from = addDays(to, -6);
  const taskOf = new Map(input.tasks.map((task) => [task.id, task]));
  const inWeek = (timestamp: string | null) => {
    if (!timestamp) return false;
    const day = toDateKey(new Date(timestamp));
    return day >= from && day <= to;
  };

  const slipped = input.tasks
    .filter((task) => isOpen(task) && task.dueDate !== null && task.dueDate < to)
    .map((task) => ({ task, daysLate: daysBetween(task.dueDate as string, to) }))
    .sort(
      (a, b) =>
        b.daysLate - a.daysLate ||
        PRIORITY_WEIGHT[b.task.priority] - PRIORITY_WEIGHT[a.task.priority] ||
        a.task.title.localeCompare(b.task.title),
    );

  const missedBlocks = input.blocks
    .filter((block) => block.date < to)
    .flatMap((block) => {
      const task = taskOf.get(block.taskId);
      return task && isOpen(task) ? [{ task, block }] : [];
    })
    .sort(
      (a, b) =>
        a.block.date.localeCompare(b.block.date) || a.block.start.localeCompare(b.block.start),
    );

  const habits: HabitWeek[] = input.habits
    .filter((habit) => !habit.archived)
    .map((habit) => ({
      habit,
      stats: periodStats(habit, logsByDate(input.logs, habit.id), from, to, to),
    }))
    .filter((entry) => entry.stats.expected > 0 || entry.stats.skipped > 0);

  const planned = new Set(input.blocks.map((block) => block.taskId));
  const upcoming: UpcomingDay[] = [];
  for (let offset = 1; offset <= 7; offset += 1) {
    const date = addDays(to, offset);
    const due = input.tasks.filter((task) => isOpen(task) && task.dueDate === date);
    const milestones = input.milestones.filter((m) => !m.done && m.dueDate === date);
    if (due.length === 0 && milestones.length === 0) continue;
    upcoming.push({
      date,
      due,
      unplanned: due.filter((task) => !planned.has(task.id)),
      milestones,
    });
  }

  return {
    from,
    to,
    completed: input.tasks.filter((task) => task.status === 'completed' && inWeek(task.completedAt))
      .length,
    created: input.tasks.filter((task) => inWeek(task.createdAt)).length,
    slipped,
    missedBlocks,
    habits,
    upcoming,
  };
}

export interface RescheduleTarget {
  label: string;
  date: string;
}

/** Where a slipped task can go with one click: today, tomorrow, or the start of next week. */
export function rescheduleTargets(today: string): RescheduleTarget[] {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const untilMonday = (8 - weekday) % 7 || 7;
  const targets: RescheduleTarget[] = [
    { label: 'Today', date: today },
    { label: 'Tomorrow', date: addDays(today, 1) },
  ];
  // On Sunday the next Monday is tomorrow, so it would repeat the line above.
  if (untilMonday > 1) targets.push({ label: 'Next Monday', date: addDays(today, untilMonday) });
  return targets;
}
