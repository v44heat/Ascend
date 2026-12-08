import type { TaskInput } from '../src/shared/tasks';

export function taskInput(overrides: Partial<TaskInput> = {}): TaskInput {
  return {
    title: 'Write report',
    description: '',
    categoryId: null,
    projectId: null,
    priority: 'medium',
    status: 'pending',
    startDate: null,
    dueDate: null,
    dueTime: null,
    recurrence: null,
    subtasks: [],
    ...overrides,
  };
}
