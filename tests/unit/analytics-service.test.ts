import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { AnalyticsService } from '../../src/main/services/analytics-service';
import { HabitService } from '../../src/main/services/habit-service';
import { ProjectService } from '../../src/main/services/project-service';
import { TaskService } from '../../src/main/services/task-service';
import { taskInput } from '../support';

// 2026-03-02 is a Monday; the report is read on Sunday 8 March at noon.
let db: Db;
let clock: Date;
let tasks: TaskService;
let projects: ProjectService;
let habits: HabitService;
let analytics: AnalyticsService;

const at = (day: number, hour = 9) => new Date(2026, 2, day, hour, 0);
const key = (day: number) => `2026-03-${String(day).padStart(2, '0')}`;

beforeEach(() => {
  clock = at(2);
  db = openDatabase(':memory:');
  tasks = new TaskService(db, () => clock);
  projects = new ProjectService(db, () => clock);
  habits = new HabitService(db, () => clock);
  analytics = new AnalyticsService(db, () => clock);
});
afterEach(() => db.close());

/** A week of activity, built on the days it happened. */
function seedWeek() {
  const make = (title: string, dueDate: string | null) =>
    tasks.create(taskInput({ title, dueDate }));
  const a = make('On time', key(2));
  const b = make('Late', key(1));
  const c = make('No date', null);
  make('Far off', key(10));
  make('Overdue', key(5));
  const f = make('Due today', key(8));
  const g = make('Dropped', null);
  const h = make('Deleted', null);
  tasks.setStatus(f.id, 'in_progress');
  tasks.setStatus(g.id, 'cancelled');
  tasks.setStatus(a.id, 'completed');
  clock = at(3);
  tasks.setStatus(b.id, 'completed');
  tasks.setStatus(c.id, 'completed');
  clock = at(4);
  tasks.delete(h.id);
  make('Added midweek', key(4));
  clock = at(8, 12);
  return { a, b, c };
}

describe('task history', () => {
  it('counts completions and creations on the days they happened', () => {
    seedWeek();
    const report = analytics.report({ from: key(2), to: key(8) });
    expect(report.range).toEqual({ from: key(2), to: key(8) });
    expect(report.daily).toHaveLength(7);
    const day = (n: number) => report.daily.find((point) => point.date === key(n));
    expect(day(2)).toMatchObject({ completed: 1, onTime: 1, created: 8 });
    expect(day(3)).toMatchObject({ completed: 2, onTime: 0, created: 0 });
    expect(day(4)).toMatchObject({ completed: 0, created: 1 });
    expect(day(5)).toMatchObject({ completed: 0, created: 0 });
  });

  it('splits completions into on time, late and undated', () => {
    seedWeek();
    const { totals } = analytics.report({ from: key(2), to: key(8) });
    expect(totals).toMatchObject({ completed: 3, onTime: 1, late: 1, undated: 1, created: 9 });
  });

  it('only counts the days asked for', () => {
    seedWeek();
    const report = analytics.report({ from: key(3), to: key(4) });
    expect(report.daily.map((point) => point.date)).toEqual([key(3), key(4)]);
    expect(report.totals).toMatchObject({ completed: 2, created: 1 });
  });

  it('stops counting a completion that was reopened', () => {
    const { a } = seedWeek();
    tasks.setStatus(a.id, 'pending');
    const { totals } = analytics.report({ from: key(2), to: key(8) });
    expect(totals.completed).toBe(2);
  });

  it('ends at today and starts at the first record when asked to', () => {
    seedWeek();
    const report = analytics.report({ from: null, to: '2026-12-31' });
    expect(report.range).toEqual({ from: key(2), to: key(8) });
  });

  it('falls back to the last 30 days when there is nothing yet', () => {
    clock = at(8, 12);
    const report = analytics.report({ from: null, to: key(8) });
    expect(report.range).toEqual({ from: '2026-02-07', to: key(8) });
    expect(report.totals).toMatchObject({ completed: 0, created: 0 });
    expect(report.daily).toHaveLength(30);
  });
});

describe('the position right now', () => {
  it('describes open work whatever range is chosen', () => {
    seedWeek();
    const wide = analytics.report({ from: key(2), to: key(8) });
    const narrow = analytics.report({ from: key(7), to: key(8) });
    expect(narrow.outstanding).toEqual(wide.outstanding);
    expect(wide.outstanding).toEqual({
      open: 4,
      pending: 3,
      inProgress: 1,
      overdue: 2, // the one due on the 5th and the one added for the 4th
      dueToday: 1,
      undated: 0,
    });
    expect(wide.statuses).toEqual({ pending: 3, in_progress: 1, completed: 3, cancelled: 1 });
  });

  it('leaves out deleted tasks', () => {
    seedWeek();
    const { statuses } = analytics.report({ from: key(2), to: key(8) });
    expect(Object.values(statuses).reduce((sum, value) => sum + value, 0)).toBe(8);
  });
});

describe('projects and habits', () => {
  const projectInput = (title: string) => ({
    title,
    description: '',
    goalId: null,
    priority: 'medium' as const,
    startDate: null,
    dueDate: null,
    weighted: false,
    notes: '',
    links: [],
  });
  const milestone = (title: string, dueDate: string | null) => ({
    title,
    description: '',
    instructions: '',
    priority: 'medium' as const,
    dueDate,
    weight: 1,
    notes: '',
    checklist: [],
    dependsOn: [],
    links: [],
  });

  it('compares live projects by milestone progress and ignores archived ones', () => {
    const live = projects.createProject(projectInput('Thesis'));
    projects.createMilestone(live.id, milestone('Draft', key(1)));
    const withTwo = projects.createMilestone(live.id, milestone('Edit', key(20)));
    clock = at(5);
    projects.setMilestoneDone(withTwo.milestones[1]!.id, true);
    const old = projects.createProject(projectInput('Old'));
    projects.setProjectArchived(old.id, true);
    clock = at(8, 12);
    const report = analytics.report({ from: key(2), to: key(8) });
    expect(report.projects).toEqual([
      {
        id: live.id,
        title: 'Thesis',
        goalTitle: null,
        progress: 50,
        done: 1,
        total: 2,
        overdue: 1,
        weighted: false,
      },
    ]);
    expect(report.totals.milestonesCompleted).toBe(1);
    expect(analytics.report({ from: key(6), to: key(8) }).totals.milestonesCompleted).toBe(0);
  });

  it('measures how closely each habit was kept over the range', () => {
    const habit = habits.create({
      name: 'Read',
      description: '',
      kind: 'daily',
      weekdays: [],
      intervalDays: null,
      weeklyTarget: null,
      startDate: key(2),
      endDate: null,
    });
    clock = at(3);
    habits.checkIn({ habitId: habit.id, date: key(2), status: 'done', note: '' });
    habits.checkIn({ habitId: habit.id, date: key(3), status: 'done', note: '' });
    clock = at(8, 12);
    const report = analytics.report({ from: key(2), to: key(8) });
    expect(report.habits).toHaveLength(1);
    expect(report.habits[0]).toMatchObject({
      name: 'Read',
      done: 2,
      expected: 7,
      missed: 4,
      percent: 28.6,
      currentStreak: 0,
      longestStreak: 2,
      streakUnit: 'day',
    });
    expect(report.habits[0]?.weeks).toEqual([{ start: key(2), percent: 28.6 }]);
    expect(report.habitOverall).toBe(28.6);
    habits.setArchived(habit.id, true);
    const archived = analytics.report({ from: key(2), to: key(8) });
    expect(archived.habits).toEqual([]);
    expect(archived.habitOverall).toBeNull();
  });
});
