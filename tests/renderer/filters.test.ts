import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  dueLabel,
  isOverdue,
  listTasks,
  weeklyCompletions,
} from '../../src/renderer/src/features/tasks/filters';
import {
  taskFormSchema,
  toFormValues,
  toTaskInput,
} from '../../src/renderer/src/features/tasks/form';
import { taskInputSchema, type Task } from '../../src/shared/tasks';

const now = new Date(2026, 0, 10, 12, 0);

let serial = 0;
function task(overrides: Partial<Task> = {}): Task {
  serial++;
  return {
    id: String(serial),
    title: `Task ${serial}`,
    description: '',
    categoryId: null,
    projectId: null,
    priority: 'medium',
    status: 'pending',
    startDate: null,
    dueDate: null,
    dueTime: null,
    recurrence: null,
    createdAt: new Date(2026, 0, 1, 0, serial).toISOString(),
    updatedAt: '',
    completedAt: null,
    subtasks: [],
    reminders: [],
    ...overrides,
  };
}

const titles = (tasks: Task[]) => tasks.map((item) => item.title);

describe('overdue rules', () => {
  it('respects the time of day', () => {
    expect(isOverdue(task({ dueDate: '2026-01-10', dueTime: '11:59' }), now)).toBe(true);
    expect(isOverdue(task({ dueDate: '2026-01-10', dueTime: '12:01' }), now)).toBe(false);
    expect(isOverdue(task({ dueDate: '2026-01-10' }), now)).toBe(false);
    expect(isOverdue(task({ dueDate: '2026-01-09' }), now)).toBe(true);
  });

  it('never marks finished tasks overdue', () => {
    expect(isOverdue(task({ dueDate: '2025-01-01', status: 'completed' }), now)).toBe(false);
    expect(isOverdue(task({ dueDate: '2025-01-01', status: 'cancelled' }), now)).toBe(false);
  });

  it('labels deadlines', () => {
    expect(dueLabel(task({ dueDate: '2026-01-11' }), now)).toEqual({
      text: 'Tomorrow',
      tone: 'warning',
    });
    expect(dueLabel(task({ dueDate: '2026-01-09' }), now)?.tone).toBe('danger');
  });
});

describe('listTasks', () => {
  const tasks = [
    task({ title: 'Undated', priority: 'critical' }),
    task({ title: 'Later', dueDate: '2026-01-20', description: 'quarterly budget' }),
    task({
      title: 'Soon',
      dueDate: '2026-01-11',
      subtasks: [{ id: 's', title: 'Call', done: false }],
    }),
    task({ title: 'Done', status: 'completed' }),
  ];

  it('shows open tasks by deadline, undated last', () => {
    expect(titles(listTasks(tasks, DEFAULT_FILTERS, now))).toEqual(['Soon', 'Later', 'Undated']);
  });

  it('searches titles, descriptions and subtasks', () => {
    const search = (query: string) => titles(listTasks(tasks, { ...DEFAULT_FILTERS, query }, now));
    expect(search('budget QUARTERLY')).toEqual(['Later']);
    expect(search('call')).toEqual(['Soon']);
  });

  it('filters and sorts by priority and creation', () => {
    expect(titles(listTasks(tasks, { ...DEFAULT_FILTERS, priority: 'critical' }, now))).toEqual([
      'Undated',
    ]);
    expect(titles(listTasks(tasks, { ...DEFAULT_FILTERS, sort: 'newest' }, now))).toEqual([
      'Soon',
      'Later',
      'Undated',
    ]);
    expect(
      titles(listTasks(tasks, { ...DEFAULT_FILTERS, view: 'all', status: 'completed' }, now)),
    ).toEqual(['Done']);
  });
});

describe('weeklyCompletions', () => {
  it('groups by local day', () => {
    const days = weeklyCompletions(
      [
        new Date(2026, 0, 10, 0, 5).toISOString(),
        new Date(2026, 0, 9, 23, 55).toISOString(),
        new Date(2026, 0, 1).toISOString(),
      ],
      now,
    );
    expect(days.map((day) => day.count)).toEqual([0, 0, 0, 0, 0, 1, 1]);
  });
});

describe('task form', () => {
  it('turns blank fields into valid input and drops empty subtasks', () => {
    const values = {
      ...toFormValues(null, { priority: 'high', reminders: [] }),
      title: ' Plan ',
      subtasks: [{ subtaskId: '', title: '  ', done: false }],
    };
    expect(taskFormSchema.safeParse(values).success).toBe(true);
    const input = taskInputSchema.parse(toTaskInput(values));
    expect(input).toMatchObject({ title: 'Plan', priority: 'high', dueDate: null, subtasks: [] });
  });

  it('applies the same schedule rules as the main process', () => {
    const values = {
      ...toFormValues(null, { priority: 'low', reminders: [] }),
      title: 'x',
      repeat: 'daily' as const,
    };
    expect(taskFormSchema.safeParse(values).success).toBe(false);
  });
});
