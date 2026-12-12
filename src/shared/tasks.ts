import { z } from 'zod';
import { dateSchema, idSchema, timeSchema } from './fields';
import { reminderProblems, remindersField, type Reminder } from './reminders';

export { idSchema };

export const PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export const STATUSES = ['pending', 'in_progress', 'completed', 'cancelled'] as const;
export const FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;
export const CATEGORY_COLORS = [
  'violet',
  'blue',
  'teal',
  'green',
  'amber',
  'rose',
  'slate',
] as const;

export const prioritySchema = z.enum(PRIORITIES);
export const statusSchema = z.enum(STATUSES);
export type Priority = z.infer<typeof prioritySchema>;
export type TaskStatus = z.infer<typeof statusSchema>;
export type Frequency = (typeof FREQUENCIES)[number];
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export const LIMITS = { title: 200, description: 5000, categoryName: 40, subtasks: 100 } as const;

const titleSchema = z
  .string()
  .trim()
  .min(1, 'Enter a title.')
  .max(LIMITS.title, `Keep the title under ${LIMITS.title} characters.`);

export const recurrenceSchema = z
  .strictObject({
    frequency: z.enum(FREQUENCIES),
    interval: z.int().min(1, 'Repeat at least every 1.').max(365, 'Use 365 or less.'),
    /** Weekly only: the days of the week to repeat on, 0 (Sunday) to 6. Empty means the due date's day. */
    weekdays: z.array(z.int().min(0).max(6)).max(7).optional(),
    /** The last day a new occurrence may fall on. Leave out to repeat forever. */
    until: dateSchema.nullable().optional(),
  })
  .superRefine((recurrence, context) => {
    const days = recurrence.weekdays ?? [];
    if (days.length > 0 && recurrence.frequency !== 'weekly') {
      context.addIssue({
        code: 'custom',
        path: ['weekdays'],
        message: 'Days of the week only apply to weekly tasks.',
      });
    }
    if (new Set(days).size !== days.length) {
      context.addIssue({
        code: 'custom',
        path: ['weekdays'],
        message: 'Each day can be chosen once.',
      });
    }
  });
export type Recurrence = z.infer<typeof recurrenceSchema>;

export const subtaskInputSchema = z.strictObject({
  id: idSchema.optional(),
  title: titleSchema,
  done: z.boolean(),
});

interface Schedule {
  startDate: string | null;
  dueDate: string | null;
  dueTime: string | null;
  recurrence: { until?: string | null | undefined } | null;
}

/** Rules that involve more than one field. Shared by the form and the main process. */
export function scheduleProblems(task: Schedule) {
  const problems: {
    field: 'startDate' | 'dueDate' | 'dueTime' | 'recurrence';
    message: string;
  }[] = [];
  if (task.dueTime && !task.dueDate) {
    problems.push({ field: 'dueDate', message: 'Add a due date to use a due time.' });
  }
  if (task.recurrence && !task.dueDate) {
    problems.push({ field: 'dueDate', message: 'A repeating task needs a due date.' });
  }
  if (task.recurrence?.until && task.dueDate && task.recurrence.until < task.dueDate) {
    problems.push({ field: 'recurrence', message: 'The end date is before the due date.' });
  }
  if (task.startDate && task.dueDate && task.startDate > task.dueDate) {
    problems.push({ field: 'startDate', message: 'The start date is after the due date.' });
  }
  return problems;
}

const reminders = (task: { dueDate: string | null; reminders?: Reminder['spec'][] | undefined }) =>
  reminderProblems(task, task.reminders ?? []);

export const taskInputSchema = z
  .strictObject({
    title: titleSchema,
    description: z.string().max(LIMITS.description, 'The description is too long.'),
    categoryId: idSchema.nullable(),
    /** The project this task belongs to, if any. */
    projectId: idSchema.nullable(),
    priority: prioritySchema,
    status: statusSchema,
    startDate: dateSchema.nullable(),
    dueDate: dateSchema.nullable(),
    dueTime: timeSchema.nullable(),
    recurrence: recurrenceSchema.nullable(),
    subtasks: z.array(subtaskInputSchema).max(LIMITS.subtasks),
    /** The complete set of reminders. Leave it out to keep the task's reminders as they are. */
    reminders: remindersField.optional(),
  })
  .superRefine((task, context) => {
    for (const problem of scheduleProblems(task)) {
      context.addIssue({ code: 'custom', path: [problem.field], message: problem.message });
    }
    const reminderProblem = reminders(task);
    if (reminderProblem) {
      context.addIssue({ code: 'custom', path: ['reminders'], message: reminderProblem });
    }
  });
export type TaskInput = z.infer<typeof taskInputSchema>;

export const taskUpdateSchema = z.strictObject({ id: idSchema, input: taskInputSchema });
export const taskStatusChangeSchema = z.strictObject({ id: idSchema, status: statusSchema });
export const subtaskToggleSchema = z.strictObject({ subtaskId: idSchema, done: z.boolean() });

export const categoryInputSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name.')
    .max(LIMITS.categoryName, `Keep the name under ${LIMITS.categoryName} characters.`),
  color: z.enum(CATEGORY_COLORS),
});
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export const categoryUpdateSchema = z.strictObject({ id: idSchema, input: categoryInputSchema });

export interface Category {
  id: string;
  name: string;
  color: CategoryColor;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  categoryId: string | null;
  projectId: string | null;
  priority: Priority;
  status: TaskStatus;
  startDate: string | null;
  dueDate: string | null;
  dueTime: string | null;
  recurrence: Recurrence | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  subtasks: Subtask[];
  reminders: Reminder[];
}

export interface TaskSnapshot {
  tasks: Task[];
  categories: Category[];
}

export type ActivityAction =
  | 'created'
  | 'updated'
  | 'completed'
  | 'reopened'
  | 'cancelled'
  | 'started'
  | 'deleted'
  | 'restored';

export interface ActivityEntry {
  id: number;
  taskId: string;
  title: string;
  action: ActivityAction;
  occurredAt: string;
}

export interface ActivitySummary {
  recent: ActivityEntry[];
  /** UTC timestamps of completions that still stand, covering at least the last seven local days. */
  completions: string[];
}
