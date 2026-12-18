import { describe, expect, it } from 'vitest';
import type { TaskBlock } from '../../src/shared/blocks';
import type { Habit, HabitLog } from '../../src/shared/habits';
import {
  buildReview,
  buildToday,
  greeting,
  rescheduleTargets,
  suggestOrder,
  type PlanInput,
} from '../../src/shared/planning';
import type { Task } from '../../src/shared/tasks';

// Thursday 17 December 2026, 10:00 local time.
const NOW = new Date(2026, 11, 17, 10, 0);
const TODAY = '2026-12-17';

function task(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    title: `Task ${id}`,
    description: '',
    categoryId: null,
    projectId: null,
    priority: 'medium',
    status: 'pending',
    startDate: null,
    dueDate: null,
    dueTime: null,
    recurrence: null,
    createdAt: '2026-11-01T08:00:00',
    updatedAt: '',
    completedAt: null,
    subtasks: [],
    reminders: [],
    ...overrides,
  };
}
const block = (taskId: string, date: string, start: string, minutes = 60): TaskBlock => ({
  taskId,
  date,
  start,
  minutes,
  updatedAt: '',
});
const habit = (id: string, overrides: Partial<Habit> = {}): Habit => ({
  id,
  name: `Habit ${id}`,
  description: '',
  kind: 'daily',
  weekdays: [],
  intervalDays: null,
  weeklyTarget: null,
  startDate: '2026-12-01',
  endDate: null,
  archived: false,
  createdAt: '',
  updatedAt: '',
  ...overrides,
});
const input = (overrides: Partial<PlanInput> = {}): PlanInput => ({
  tasks: [],
  blocks: [],
  habits: [],
  logs: [],
  milestones: [],
  ...overrides,
});

describe('suggested order', () => {
  it('puts overdue before due today before planned, with reasons', () => {
    const tasks = [
      task('planned'),
      task('today', { dueDate: TODAY }),
      task('late', { dueDate: '2026-12-14' }),
      task('yesterday', { dueDate: '2026-12-16' }),
      task('unrelated'),
    ];
    const result = suggestOrder(tasks, [block('planned', TODAY, '14:00')], NOW);
    expect(result.map((s) => s.task.id)).toEqual(['late', 'yesterday', 'today', 'planned']);
    expect(result.map((s) => s.reason)).toEqual([
      'Overdue by 3 days',
      'Overdue since yesterday',
      'Due today',
      'Planned 14:00–15:00',
    ]);
  });

  it('lets priority break ties and ranks a missed time above a plain due today', () => {
    const result = suggestOrder(
      [
        task('plain', { dueDate: TODAY }),
        task('urgent', { dueDate: TODAY, priority: 'critical' }),
        task('missed', { dueDate: TODAY, dueTime: '08:00' }),
        task('soon', { dueDate: TODAY, dueTime: '11:00' }),
      ],
      [],
      NOW,
    );
    expect(result.map((s) => s.task.id)).toEqual(['missed', 'urgent', 'soon', 'plain']);
    expect(result[0]!.reason).toBe('Was due at 08:00');
    expect(result[3]!.reason).toBe('Due today');
    expect(result[2]!.reason).toBe('Due at 11:00');
  });

  it('adds urgent tasks due in the next two days and ignores finished or far ones', () => {
    const result = suggestOrder(
      [
        task('hi', { dueDate: '2026-12-18', priority: 'high' }),
        task('crit', { dueDate: '2026-12-19', priority: 'critical' }),
        task('low', { dueDate: '2026-12-18' }),
        task('far', { dueDate: '2026-12-25', priority: 'critical' }),
        task('done', { dueDate: TODAY, status: 'completed' }),
        task('gone', { dueDate: TODAY, status: 'cancelled' }),
      ],
      [],
      NOW,
    );
    expect(result.map((s) => [s.task.id, s.reason])).toEqual([
      ['crit', 'Critical, due in 2 days'],
      ['hi', 'High priority, due tomorrow'],
    ]);
  });

  it('does not count time planned for another day', () => {
    expect(suggestOrder([task('a')], [block('a', '2026-12-18', '09:00')], NOW)).toEqual([]);
  });
});

describe('today', () => {
  it('counts what is due, overdue and done', () => {
    const plan = buildToday(
      input({
        tasks: [
          task('a', { dueDate: TODAY }),
          task('b', { dueDate: '2026-12-10' }),
          task('c', { status: 'completed', completedAt: new Date(2026, 11, 17, 8).toISOString() }),
          task('d', { status: 'completed', completedAt: new Date(2026, 11, 16, 8).toISOString() }),
        ],
      }),
      NOW,
    );
    expect(plan.date).toBe(TODAY);
    expect(plan.dueTodayCount).toBe(1);
    expect(plan.overdueCount).toBe(1);
    expect(plan.doneToday).toBe(1);
  });

  it('orders the timeline, flags clashes and finds what is next', () => {
    const plan = buildToday(
      input({
        tasks: [
          task('a', { title: 'Write' }),
          task('b', { title: 'Call' }),
          task('c', { title: 'Submit', dueDate: TODAY, dueTime: '17:00' }),
          task('d', { title: 'Done already', status: 'completed' }),
        ],
        blocks: [
          block('a', TODAY, '09:00', 120),
          block('b', TODAY, '10:30', 30),
          block('d', TODAY, '08:00'),
        ],
      }),
      NOW,
    );
    expect(plan.timeline.map((item) => [item.title, item.time])).toEqual([
      ['Done already', '08:00'],
      ['Write', '09:00'],
      ['Call', '10:30'],
      ['Submit', '17:00'],
    ]);
    const write = plan.timeline.find((item) => item.title === 'Write')!;
    const call = plan.timeline.find((item) => item.title === 'Call')!;
    expect(write.clashes).toBe(true);
    expect(call.clashes).toBe(true);
    expect(plan.timeline.find((item) => item.title === 'Submit')!.clashes).toBe(false);
    expect(plan.next?.title).toBe('Write');
  });

  it('lists habits that still need a check-in and milestones due', () => {
    const logs: HabitLog[] = [{ habitId: 'h2', date: TODAY, status: 'done', note: '' }];
    const plan = buildToday(
      input({
        habits: [habit('h1'), habit('h2'), habit('h3', { archived: true })],
        logs,
        milestones: [
          { id: 'm1', projectId: 'p', title: 'Beta', dueDate: TODAY, done: false },
          { id: 'm2', projectId: 'p', title: 'Late', dueDate: '2026-12-01', done: false },
          { id: 'm3', projectId: 'p', title: 'Done', dueDate: TODAY, done: true },
          { id: 'm4', projectId: 'p', title: 'Later', dueDate: '2026-12-30', done: false },
        ],
      }),
      NOW,
    );
    expect(plan.habitsDue.map((h) => h.id)).toEqual(['h1']);
    expect(plan.habitsDoneCount).toBe(1);
    expect(plan.milestones.map((m) => m.id).sort()).toEqual(['m1', 'm2']);
  });

  it('greets by the time of day', () => {
    expect(greeting(new Date(2026, 11, 17, 7))).toMatch(/morning/i);
    expect(greeting(new Date(2026, 11, 17, 14))).toMatch(/afternoon/i);
    expect(greeting(new Date(2026, 11, 17, 20))).toMatch(/evening/i);
  });
});

describe('weekly review', () => {
  it('covers the seven days ending today', () => {
    const review = buildReview(input(), NOW);
    expect([review.from, review.to]).toEqual(['2026-12-11', TODAY]);
  });

  it('counts finished and added tasks inside the window only', () => {
    const review = buildReview(
      input({
        tasks: [
          task('a', {
            status: 'completed',
            completedAt: new Date(2026, 11, 12, 9).toISOString(),
            createdAt: new Date(2026, 11, 1).toISOString(),
          }),
          task('b', {
            status: 'completed',
            completedAt: new Date(2026, 11, 1, 9).toISOString(),
            createdAt: new Date(2026, 11, 1).toISOString(),
          }),
          task('c', { createdAt: new Date(2026, 11, 15, 9).toISOString() }),
        ],
      }),
      NOW,
    );
    expect(review.completed).toBe(1);
    expect(review.created).toBe(1);
  });

  it('lists slipped tasks oldest first and skips finished and future ones', () => {
    const review = buildReview(
      input({
        tasks: [
          task('new', { dueDate: '2026-12-16' }),
          task('old', { dueDate: '2026-12-10' }),
          task('done', { dueDate: '2026-12-10', status: 'completed' }),
          task('today', { dueDate: TODAY }),
          task('none'),
        ],
      }),
      NOW,
    );
    expect(review.slipped.map((s) => [s.task.id, s.daysLate])).toEqual([
      ['old', 7],
      ['new', 1],
    ]);
  });

  it('finds planned time that passed for tasks that are still open', () => {
    const review = buildReview(
      input({
        tasks: [task('a'), task('b', { status: 'completed' })],
        blocks: [
          block('a', '2026-12-15', '09:00'),
          block('b', '2026-12-15', '10:00'),
          block('a', TODAY, '09:00'),
        ],
      }),
      NOW,
    );
    expect(review.missedBlocks.map((m) => m.task.id)).toEqual(['a']);
  });

  it('shows the week ahead with what is not planned yet', () => {
    const review = buildReview(
      input({
        tasks: [
          task('a', { dueDate: '2026-12-18' }),
          task('b', { dueDate: '2026-12-18' }),
          task('c', { dueDate: '2026-12-30' }),
        ],
        blocks: [block('a', '2026-12-18', '09:00')],
        milestones: [
          { id: 'm', projectId: 'p', title: 'Ship', dueDate: '2026-12-20', done: false },
        ],
      }),
      NOW,
    );
    expect(review.upcoming.map((d) => d.date)).toEqual(['2026-12-18', '2026-12-20']);
    expect(review.upcoming[0]!.unplanned.map((t) => t.id)).toEqual(['b']);
    expect(review.upcoming[1]!.milestones).toHaveLength(1);
  });

  it('reports each habit with what was due', () => {
    const review = buildReview(
      input({
        habits: [habit('h1', { startDate: '2026-12-11' }), habit('h2', { archived: true })],
        logs: [
          { habitId: 'h1', date: '2026-12-12', status: 'done', note: '' },
          { habitId: 'h1', date: '2026-12-13', status: 'done', note: '' },
        ],
      }),
      NOW,
    );
    expect(review.habits).toHaveLength(1);
    expect(review.habits[0]!.stats.done).toBe(2);
    expect(review.habits[0]!.stats.expected).toBe(7);
  });
});

describe('reschedule targets', () => {
  it('offers today, tomorrow and next Monday', () => {
    expect(rescheduleTargets(TODAY)).toEqual([
      { label: 'Today', date: TODAY },
      { label: 'Tomorrow', date: '2026-12-18' },
      { label: 'Next Monday', date: '2026-12-21' },
    ]);
  });

  it('skips next Monday when it is tomorrow, and picks the following one on a Monday', () => {
    expect(rescheduleTargets('2026-12-20').map((t) => t.label)).toEqual(['Today', 'Tomorrow']);
    expect(rescheduleTargets('2026-12-21').at(-1)).toEqual({
      label: 'Next Monday',
      date: '2026-12-28',
    });
  });
});
