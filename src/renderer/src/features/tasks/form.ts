import { z } from 'zod';
import {
  FREQUENCIES,
  LIMITS,
  PRIORITIES,
  STATUSES,
  scheduleProblems,
  type Priority,
  type Task,
  type TaskInput,
} from '../../../../shared/tasks';

/** The editor works in strings, as HTML controls do. Empty means "not set". */
export const taskFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Enter a title.')
      .max(LIMITS.title, `Keep the title under ${LIMITS.title} characters.`),
    description: z.string().max(LIMITS.description, 'The description is too long.'),
    categoryId: z.string(),
    projectId: z.string(),
    priority: z.enum(PRIORITIES),
    status: z.enum(STATUSES),
    startDate: z.string(),
    dueDate: z.string(),
    dueTime: z.string(),
    repeat: z.enum(['none', ...FREQUENCIES]),
    interval: z.string(),
    /** Weekly only: days of the week to repeat on, 0 (Sunday) to 6. */
    weekdays: z.array(z.number()),
    /** The last day a new occurrence may fall on. Empty means forever. */
    until: z.string(),
    subtasks: z.array(
      z.object({
        subtaskId: z.string(),
        title: z.string().max(LIMITS.title, 'This subtask is too long.'),
        done: z.boolean(),
      }),
    ),
    /** Minutes before the deadline. Only used while the task has a due date. */
    reminderOffsets: z.array(z.number()),
    customReminders: z.array(z.object({ date: z.string(), time: z.string() })),
  })
  .superRefine((values, context) => {
    const interval = Number(values.interval);
    if (
      values.repeat !== 'none' &&
      !(Number.isInteger(interval) && interval >= 1 && interval <= 365)
    ) {
      context.addIssue({ code: 'custom', path: ['interval'], message: 'Use 1 to 365.' });
    }
    const problems = scheduleProblems({
      startDate: values.startDate || null,
      dueDate: values.dueDate || null,
      dueTime: values.dueTime || null,
      recurrence: values.repeat !== 'none' ? { until: values.until || null } : null,
    });
    for (const problem of problems) {
      const path = problem.field === 'recurrence' ? 'until' : problem.field;
      context.addIssue({ code: 'custom', path: [path], message: problem.message });
    }
  });

export type TaskFormValues = z.infer<typeof taskFormSchema>;

export interface NewTaskDefaults {
  priority: Priority;
  /** Reminder offsets added to a new task. */
  reminders: number[];
  dueDate?: string | undefined;
  projectId?: string | undefined;
}

export function toFormValues(task: Task | null, defaults: NewTaskDefaults): TaskFormValues {
  const specs = task?.reminders.map((reminder) => reminder.spec) ?? [];
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    categoryId: task?.categoryId ?? '',
    projectId: task ? (task.projectId ?? '') : (defaults.projectId ?? ''),
    priority: task?.priority ?? defaults.priority,
    status: task?.status ?? 'pending',
    startDate: task?.startDate ?? '',
    dueDate: task ? (task.dueDate ?? '') : (defaults.dueDate ?? ''),
    reminderOffsets: task
      ? specs.flatMap((spec) => (spec.kind === 'offset' ? [spec.offsetMinutes] : []))
      : defaults.reminders,
    customReminders: specs.flatMap((spec) =>
      spec.kind === 'custom' ? [{ date: spec.date, time: spec.time }] : [],
    ),
    dueTime: task?.dueTime ?? '',
    repeat: task?.recurrence?.frequency ?? 'none',
    interval: String(task?.recurrence?.interval ?? 1),
    weekdays: task?.recurrence?.weekdays ?? [],
    until: task?.recurrence?.until ?? '',
    subtasks: task?.subtasks.map(({ id, title, done }) => ({ subtaskId: id, title, done })) ?? [],
  };
}

export function toTaskInput(values: TaskFormValues): TaskInput {
  return {
    title: values.title.trim(),
    description: values.description,
    categoryId: values.categoryId || null,
    projectId: values.projectId || null,
    priority: values.priority,
    status: values.status,
    startDate: values.startDate || null,
    dueDate: values.dueDate || null,
    dueTime: values.dueTime || null,
    recurrence:
      values.repeat === 'none'
        ? null
        : {
            frequency: values.repeat,
            interval: Number(values.interval),
            ...(values.repeat === 'weekly' &&
              values.weekdays.length > 0 && { weekdays: [...values.weekdays].sort() }),
            ...(values.until && { until: values.until }),
          },
    // Blank rows are dropped rather than reported as errors.
    subtasks: values.subtasks
      .filter((subtask) => subtask.title.trim())
      .map(({ subtaskId, title, done }) => ({
        ...(subtaskId && { id: subtaskId }),
        title: title.trim(),
        done,
      })),
    reminders: [
      ...(values.dueDate
        ? values.reminderOffsets.map((offsetMinutes) => ({
            kind: 'offset' as const,
            offsetMinutes,
          }))
        : []),
      ...values.customReminders.map(({ date, time }) => ({ kind: 'custom' as const, date, time })),
    ],
  };
}
