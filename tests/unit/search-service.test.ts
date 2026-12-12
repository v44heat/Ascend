import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { HabitService } from '../../src/main/services/habit-service';
import { ProjectService } from '../../src/main/services/project-service';
import { SearchService } from '../../src/main/services/search-service';
import { TaskService } from '../../src/main/services/task-service';
import { taskInput } from '../support';

let db: Db;
let search: SearchService;
let tasks: TaskService;
let projects: ProjectService;
let habits: HabitService;

beforeEach(() => {
  db = openDatabase(':memory:');
  search = new SearchService(db);
  tasks = new TaskService(db);
  projects = new ProjectService(db);
  habits = new HabitService(db);
});
afterEach(() => db.close());

const titles = (text: string) =>
  search.search(text).map((result) => `${result.kind}:${result.title}`);

describe('global search', () => {
  it('finds nothing for very short or empty text', () => {
    tasks.create(taskInput({ title: 'Quarterly report' }));
    expect(search.search('')).toEqual([]);
    expect(search.search(' q ')).toEqual([]);
  });

  it('matches every word, in any order, ignoring case', () => {
    tasks.create(taskInput({ title: 'Quarterly report for finance' }));
    tasks.create(taskInput({ title: 'Quarterly planning' }));
    expect(titles('REPORT quarterly')).toEqual(['task:Quarterly report for finance']);
  });

  it('searches descriptions and subtask titles', () => {
    tasks.create(
      taskInput({
        title: 'Move house',
        description: 'Book the removals van',
        subtasks: [{ title: 'Pack the kitchen', done: false }],
      }),
    );
    expect(titles('removals')).toEqual(['task:Move house']);
    expect(titles('kitchen')).toEqual(['task:Move house']);
  });

  it('puts titles that start with the text first, and finished items last', () => {
    tasks.create(taskInput({ title: 'Review the budget' }));
    tasks.create(taskInput({ title: 'Budget meeting' }));
    const done = tasks.create(taskInput({ title: 'Budget archive' }));
    tasks.setStatus(done.id, 'completed');
    expect(titles('budget')).toEqual([
      'task:Budget meeting',
      'task:Budget archive',
      'task:Review the budget',
    ]);
    expect(search.search('budget')[1]?.done).toBe(true);
  });

  it('leaves out deleted tasks', () => {
    const task = tasks.create(taskInput({ title: 'Secret plan' }));
    tasks.delete(task.id);
    expect(titles('secret')).toEqual([]);
  });

  it('treats percent signs and underscores literally', () => {
    tasks.create(taskInput({ title: '100% done' }));
    tasks.create(taskInput({ title: 'Something else' }));
    expect(titles('100%')).toEqual(['task:100% done']);
    expect(titles('some_hing')).toEqual([]);
  });

  it('finds projects, milestones, goals and habits', () => {
    const goal = projects.createGoal({
      title: 'Launch the product',
      description: '',
      color: 'blue',
      targetDate: null,
    });
    const project = projects.createProject({
      title: 'Launch website',
      description: '',
      goalId: goal.id,
      priority: 'medium',
      startDate: null,
      dueDate: null,
      weighted: false,
      notes: '',
      links: [],
    });
    projects.createMilestone(project.id, {
      title: 'Launch checklist',
      description: '',
      instructions: '',
      priority: 'medium',
      dueDate: null,
      weight: 1,
      notes: '',
      checklist: [],
      dependsOn: [],
      links: [],
    });
    habits.create({
      name: 'Launch day stretching',
      description: '',
      kind: 'daily',
      weekdays: [],
      intervalDays: null,
      weeklyTarget: null,
      startDate: '2026-01-01',
      endDate: null,
    });
    const kinds = search.search('launch').map((result) => result.kind);
    expect(kinds.sort()).toEqual(['goal', 'habit', 'milestone', 'project']);
    const milestone = search.search('checklist')[0];
    expect(milestone).toMatchObject({
      kind: 'milestone',
      detail: 'Launch website',
      projectId: project.id,
    });
  });

  it('limits how many results of each kind come back', () => {
    for (let n = 0; n < 12; n++) tasks.create(taskInput({ title: `Invoice ${n}` }));
    expect(search.search('invoice')).toHaveLength(6);
  });
});
