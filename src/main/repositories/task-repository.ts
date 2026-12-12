import type { Frequency, Priority, Subtask, Task, TaskStatus } from '../../shared/tasks';
import type { Db } from '../db/database';

/** A task row in application terms, including the fields only the services need. */
export interface TaskRecord extends Omit<Task, 'subtasks' | 'reminders'> {
  recurrenceAnchor: number | null;
  nextTaskId: string | null;
  deletedAt: string | null;
}

interface TaskRow {
  id: string;
  title: string;
  description: string;
  category_id: string | null;
  project_id: string | null;
  priority: Priority;
  status: TaskStatus;
  start_date: string | null;
  due_date: string | null;
  due_time: string | null;
  recurrence: Frequency | null;
  recurrence_interval: number | null;
  recurrence_anchor: number | null;
  recurrence_days: number;
  recurrence_until: string | null;
  next_task_id: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  deleted_at: string | null;
}

interface SubtaskRow {
  id: string;
  task_id: string;
  title: string;
  is_done: number;
}

const maskOf = (weekdays: readonly number[] = []) =>
  weekdays.reduce((mask, day) => mask | (1 << day), 0);
const weekdaysOf = (mask: number) =>
  [0, 1, 2, 3, 4, 5, 6].filter((day) => (mask & (1 << day)) !== 0);

const toRecord = (row: TaskRow): TaskRecord => ({
  id: row.id,
  title: row.title,
  description: row.description,
  categoryId: row.category_id,
  projectId: row.project_id,
  priority: row.priority,
  status: row.status,
  startDate: row.start_date,
  dueDate: row.due_date,
  dueTime: row.due_time,
  recurrence:
    row.recurrence && row.recurrence_interval
      ? {
          frequency: row.recurrence,
          interval: row.recurrence_interval,
          ...(row.recurrence_days > 0 && { weekdays: weekdaysOf(row.recurrence_days) }),
          ...(row.recurrence_until && { until: row.recurrence_until }),
        }
      : null,
  recurrenceAnchor: row.recurrence_anchor,
  nextTaskId: row.next_task_id,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  completedAt: row.completed_at,
  deletedAt: row.deleted_at,
});

const toRow = (task: TaskRecord): TaskRow => ({
  id: task.id,
  title: task.title,
  description: task.description,
  category_id: task.categoryId,
  project_id: task.projectId,
  priority: task.priority,
  status: task.status,
  start_date: task.startDate,
  due_date: task.dueDate,
  due_time: task.dueTime,
  recurrence: task.recurrence?.frequency ?? null,
  recurrence_interval: task.recurrence?.interval ?? null,
  recurrence_anchor: task.recurrenceAnchor,
  recurrence_days: task.recurrence ? maskOf(task.recurrence.weekdays) : 0,
  recurrence_until: task.recurrence?.until ?? null,
  next_task_id: task.nextTaskId,
  created_at: task.createdAt,
  updated_at: task.updatedAt,
  completed_at: task.completedAt,
  deleted_at: task.deletedAt,
});

const COLUMN_NAMES: (keyof TaskRow)[] = [
  'id',
  'title',
  'description',
  'category_id',
  'project_id',
  'priority',
  'status',
  'start_date',
  'due_date',
  'due_time',
  'recurrence',
  'recurrence_interval',
  'recurrence_anchor',
  'recurrence_days',
  'recurrence_until',
  'next_task_id',
  'created_at',
  'updated_at',
  'completed_at',
  'deleted_at',
];

const toSubtask = (row: SubtaskRow): Subtask => ({
  id: row.id,
  title: row.title,
  done: row.is_done === 1,
});

/** A task as the renderer sees it, before its reminders are attached. */
export type TaskView = Omit<Task, 'reminders'>;

export function toTask(record: TaskRecord, subtasks: Subtask[]): TaskView {
  const task: TaskView & Partial<TaskRecord> = { ...record, subtasks };
  delete task.recurrenceAnchor;
  delete task.nextTaskId;
  delete task.deletedAt;
  return task;
}

export class TaskRepository {
  constructor(private readonly db: Db) {}

  listActive(): TaskView[] {
    const rows = this.db
      .prepare('SELECT * FROM tasks WHERE deleted_at IS NULL ORDER BY created_at DESC, rowid DESC')
      .all() as TaskRow[];
    const subtaskRows = this.db
      .prepare(
        `SELECT s.id, s.task_id, s.title, s.is_done FROM subtasks s
         JOIN tasks t ON t.id = s.task_id WHERE t.deleted_at IS NULL ORDER BY s.position`,
      )
      .all() as SubtaskRow[];
    const byTask = Map.groupBy(subtaskRows, (row) => row.task_id);
    return rows.map((row) => toTask(toRecord(row), (byTask.get(row.id) ?? []).map(toSubtask)));
  }

  find(id: string): TaskRecord | undefined {
    const row = this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
    return row && toRecord(row);
  }

  insert(task: TaskRecord) {
    const names = COLUMN_NAMES.join(', ');
    const values = COLUMN_NAMES.map((name) => `@${name}`).join(', ');
    this.db.prepare(`INSERT INTO tasks (${names}) VALUES (${values})`).run(toRow(task));
  }

  save(task: TaskRecord) {
    const assignments = COLUMN_NAMES.filter((name) => name !== 'id')
      .map((name) => `${name} = @${name}`)
      .join(', ');
    this.db.prepare(`UPDATE tasks SET ${assignments} WHERE id = @id`).run(toRow(task));
  }

  subtasks(taskId: string): Subtask[] {
    const rows = this.db
      .prepare('SELECT * FROM subtasks WHERE task_id = ? ORDER BY position')
      .all(taskId) as SubtaskRow[];
    return rows.map(toSubtask);
  }

  findSubtask(id: string): (Subtask & { taskId: string }) | undefined {
    const row = this.db.prepare('SELECT * FROM subtasks WHERE id = ?').get(id) as
      SubtaskRow | undefined;
    return row && { ...toSubtask(row), taskId: row.task_id };
  }

  /** Makes the stored subtasks match the list, keeping the timestamps of those that remain. */
  replaceSubtasks(taskId: string, subtasks: Subtask[], at: string) {
    const keep = new Set(subtasks.map((subtask) => subtask.id));
    const remove = this.db.prepare('DELETE FROM subtasks WHERE id = ?');
    for (const existing of this.subtasks(taskId)) {
      if (!keep.has(existing.id)) remove.run(existing.id);
    }
    const upsert = this.db.prepare(
      `INSERT INTO subtasks (id, task_id, title, is_done, position, created_at, completed_at)
       VALUES (@id, @taskId, @title, @done, @position, @at, CASE WHEN @done = 1 THEN @at END)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         position = excluded.position,
         is_done = excluded.is_done,
         completed_at = CASE
           WHEN excluded.is_done = 0 THEN NULL
           ELSE COALESCE(subtasks.completed_at, excluded.completed_at)
         END`,
    );
    subtasks.forEach((subtask, position) =>
      upsert.run({ ...subtask, done: subtask.done ? 1 : 0, taskId, position, at }),
    );
  }

  setSubtaskDone(id: string, done: boolean, at: string) {
    this.db
      .prepare('UPDATE subtasks SET is_done = ?, completed_at = ? WHERE id = ?')
      .run(done ? 1 : 0, done ? at : null, id);
  }

  addCompletion(taskId: string, at: string, dueDate: string | null) {
    this.db
      .prepare('INSERT INTO task_completions (task_id, completed_at, due_date) VALUES (?, ?, ?)')
      .run(taskId, at, dueDate);
  }

  revertCompletion(taskId: string, at: string) {
    this.db
      .prepare(
        'UPDATE task_completions SET reverted_at = ? WHERE task_id = ? AND reverted_at IS NULL',
      )
      .run(at, taskId);
  }

  completionsSince(since: string): string[] {
    return this.db
      .prepare(
        `SELECT completed_at FROM task_completions
         WHERE reverted_at IS NULL AND completed_at >= ? ORDER BY completed_at`,
      )
      .pluck()
      .all(since) as string[];
  }
}
