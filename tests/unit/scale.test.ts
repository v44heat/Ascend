import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/main/db/database';
import { AnalyticsService } from '../../src/main/services/analytics-service';
import { HabitService } from '../../src/main/services/habit-service';
import { ProjectService } from '../../src/main/services/project-service';
import { ReminderService } from '../../src/main/services/reminder-service';
import { SearchService } from '../../src/main/services/search-service';
import { TaskService } from '../../src/main/services/task-service';
import { buildEvents, groupByDate } from '../../src/renderer/src/features/calendar/events';
import { DEFAULT_FILTERS, listTasks } from '../../src/renderer/src/features/tasks/filters';
import { taskInput } from '../support';

const dir = mkdtempSync(join(tmpdir(), 'ascend-scale-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const time = (work: () => unknown) => {
  const began = performance.now();
  work();
  return performance.now() - began;
};

describe('a large, long-lived database', () => {
  const db = openDatabase(join(dir, 'ascend.db'));
  const tasks = new TaskService(db);
  const reminders = new ReminderService(db);
  const habits = new HabitService(db);
  const projects = new ProjectService(db);
  const search = new SearchService(db);
  const analytics = new AnalyticsService(db);
  const TASKS = 5000;

  it('fills with five thousand tasks, projects and habit history', () => {
    const insertTasks = time(() => {
      db.transaction(() => {
        for (let index = 0; index < TASKS; index += 1) {
          const day = String((index % 28) + 1).padStart(2, '0');
          tasks.create(
            taskInput({
              title: `Task number ${index} about ${['reports', 'exams', 'chores', 'gym'][index % 4]}`,
              dueDate: `2026-03-${day}`,
              dueTime: '10:00',
              reminders: index % 5 === 0 ? [{ kind: 'offset', offsetMinutes: 30 }] : undefined,
              subtasks: [{ title: `Step for ${index}`, done: index % 2 === 0 }],
            }),
          );
        }
      })();
    });
    for (let index = 0; index < 20; index += 1) {
      projects.createProject({
        title: `Project ${index}`,
        description: '',
        goalId: null,
        priority: 'medium',
        startDate: null,
        dueDate: null,
        weighted: false,
        notes: '',
        links: [],
      });
    }
    const habit = habits.create({
      name: 'Read',
      description: '',
      kind: 'daily',
      weekdays: [],
      intervalDays: null,
      weeklyTarget: null,
      startDate: '2024-01-01',
      endDate: null,
    });
    for (let index = 0; index < 700; index += 1) {
      const date = new Date(2024, 0, 1 + index);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      habits.checkIn({ habitId: habit.id, date: key, status: 'done', note: '' });
    }
    console.info(`insert ${TASKS} tasks: ${insertTasks.toFixed(0)} ms`);
    expect(tasks.list()).toHaveLength(TASKS);
  }, 120_000);

  it.each([
    ['list every task', () => tasks.list(), 400],
    ['search by a word in a title', () => search.search('exams'), 100],
    ['search by a word in a subtask', () => search.search('Step for 4999'), 100],
    ['search for something absent', () => search.search('zzzz nothing'), 100],
    ['reminders snapshot', () => reminders.snapshot(), 100],
    ['collect due reminders', () => reminders.collectDue(), 100],
    ['habits snapshot', () => habits.snapshot(), 200],
    ['projects snapshot', () => projects.snapshot(), 200],
    [
      'analytics for all time',
      () => analytics.report({ from: '2024-01-01', to: '2026-12-31' }),
      400,
    ],
    ['activity summary', () => tasks.summary(), 200],
  ] as const)('%s stays fast', (name, work, budgetMs) => {
    work(); // warm the statement cache
    const took = Math.min(time(work), time(work), time(work));
    console.info(`${name}: ${took.toFixed(1)} ms (budget ${budgetMs} ms)`);
    expect(took).toBeLessThan(budgetMs);
  });

  describe('what the window does with them', () => {
    const now = new Date(2026, 2, 10, 9, 0);

    it.each([
      ['filter and sort the task list', () => listTasks(tasks.list(), DEFAULT_FILTERS, now), 150],
      [
        'filter by a typed search',
        () => listTasks(tasks.list(), { ...DEFAULT_FILTERS, query: 'exams step' }, now),
        150,
      ],
      [
        'sort by newest',
        () => listTasks(tasks.list(), { ...DEFAULT_FILTERS, view: 'all', sort: 'newest' }, now),
        150,
      ],
      [
        'build every calendar event',
        () => groupByDate(buildEvents(tasks.list(), now, [], null)),
        150,
      ],
    ] as const)('%s', (name, work, budgetMs) => {
      work();
      const took = Math.min(time(work), time(work), time(work));
      console.info(`${name}: ${took.toFixed(1)} ms (budget ${budgetMs} ms)`);
      expect(took).toBeLessThan(budgetMs);
    });

    it('keeps the task snapshot small enough to send in one message', () => {
      const kilobytes = JSON.stringify(tasks.list()).length / 1024;
      console.info(`snapshot of ${TASKS} tasks: ${kilobytes.toFixed(0)} kB`);
      expect(kilobytes).toBeLessThan(12_000);
    });
  });
});
