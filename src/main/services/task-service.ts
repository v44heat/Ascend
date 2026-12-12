import { randomUUID } from 'node:crypto';
import { addDays, dayOfMonth, daysBetween, toDateKey } from '../../shared/dates';
import type {
  ActivityAction,
  ActivityEntry,
  ActivitySummary,
  Subtask,
  Task,
  TaskInput,
  TaskStatus,
} from '../../shared/tasks';
import type { Db } from '../db/database';
import { AppError } from '../errors';
import { ActivityRepository } from '../repositories/activity-repository';
import { CategoryRepository } from '../repositories/category-repository';
import { ProjectRepository } from '../repositories/project-repository';
import { ReminderRepository } from '../repositories/reminder-repository';
import { TaskRepository, toTask, type TaskRecord } from '../repositories/task-repository';
import { nextDueDate } from './recurrence';
import { offsetSpecs, syncTaskReminders } from './reminder-plan';

const STATUS_ACTIONS: Record<TaskStatus, ActivityAction> = {
  pending: 'reopened',
  in_progress: 'started',
  completed: 'completed',
  cancelled: 'cancelled',
};

export class TaskService {
  private readonly tasks: TaskRepository;
  private readonly categories: CategoryRepository;
  private readonly activity: ActivityRepository;
  private readonly reminders: ReminderRepository;
  private readonly projects: ProjectRepository;

  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.tasks = new TaskRepository(db);
    this.categories = new CategoryRepository(db);
    this.activity = new ActivityRepository(db);
    this.reminders = new ReminderRepository(db);
    this.projects = new ProjectRepository(db);
  }

  list(): Task[] {
    const byTask = Map.groupBy(this.reminders.forVisibleTasks(), (reminder) => reminder.taskId);
    return this.tasks
      .listActive()
      .map((task) => ({ ...task, reminders: byTask.get(task.id) ?? [] }));
  }

  create(input: TaskInput): Task {
    return this.transaction(() => {
      this.requireCategory(input.categoryId);
      this.requireProject(input.projectId);
      const at = this.timestamp();
      const record: TaskRecord = {
        id: randomUUID(),
        ...this.fields(input),
        recurrenceAnchor: input.recurrence && input.dueDate ? dayOfMonth(input.dueDate) : null,
        status: 'pending',
        nextTaskId: null,
        createdAt: at,
        updatedAt: at,
        completedAt: null,
        deletedAt: null,
      };
      this.tasks.insert(record);
      this.tasks.replaceSubtasks(
        record.id,
        input.subtasks.map((subtask) => ({ ...subtask, id: randomUUID() })),
        at,
      );
      syncTaskReminders(this.reminders, record, input.reminders, this.now(), at);
      this.log(record, 'created', at);
      if (input.status !== 'pending') this.changeStatus(record, input.status, at);
      return this.read(record.id);
    });
  }

  update(id: string, input: TaskInput): Task {
    return this.transaction(() => {
      const record = this.require(id);
      this.requireCategory(input.categoryId);
      this.requireProject(input.projectId);
      const at = this.timestamp();
      const dueChanged = input.dueDate !== record.dueDate;
      Object.assign(record, this.fields(input), { updatedAt: at });
      // A new due date sets a new monthly anchor; other edits keep the original one.
      record.recurrenceAnchor =
        input.recurrence && input.dueDate
          ? dueChanged || record.recurrenceAnchor === null
            ? dayOfMonth(input.dueDate)
            : record.recurrenceAnchor
          : null;
      this.tasks.save(record);

      const owned = new Set(this.tasks.subtasks(id).map((subtask) => subtask.id));
      const subtasks: Subtask[] = input.subtasks.map((subtask) => ({
        ...subtask,
        // Only this task's own subtask ids are honoured.
        id: subtask.id && owned.delete(subtask.id) ? subtask.id : randomUUID(),
      }));
      this.tasks.replaceSubtasks(id, subtasks, at);
      syncTaskReminders(this.reminders, record, input.reminders, this.now(), at);

      this.log(record, 'updated', at);
      if (input.status !== record.status) this.changeStatus(record, input.status, at);
      return this.read(id);
    });
  }

  setStatus(id: string, status: TaskStatus): Task {
    return this.transaction(() => {
      const record = this.require(id);
      if (record.status !== status) this.changeStatus(record, status, this.timestamp());
      return this.read(id);
    });
  }

  /** Hides the task. Its history is retained and it can be restored. */
  delete(id: string): null {
    return this.transaction(() => {
      const record = this.require(id);
      const at = this.timestamp();
      this.tasks.save({ ...record, deletedAt: at, updatedAt: at });
      this.reminders.dismissFiredForTask(id, at);
      this.log(record, 'deleted', at);
      return null;
    });
  }

  restore(id: string): Task {
    return this.transaction(() => {
      const record = this.tasks.find(id);
      if (!record) throw new AppError('NOT_FOUND', 'That task no longer exists.');
      if (record.deletedAt) {
        const at = this.timestamp();
        this.tasks.save({ ...record, deletedAt: null, updatedAt: at });
        this.log(record, 'restored', at);
      }
      return this.read(id);
    });
  }

  toggleSubtask(subtaskId: string, done: boolean): null {
    return this.transaction(() => {
      const subtask = this.tasks.findSubtask(subtaskId);
      if (!subtask) throw new AppError('NOT_FOUND', 'That subtask no longer exists.');
      const record = this.require(subtask.taskId);
      if (subtask.done !== done) {
        const at = this.timestamp();
        this.tasks.setSubtaskDone(subtaskId, done, at);
        this.tasks.save({ ...record, updatedAt: at });
      }
      return null;
    });
  }

  history(id: string): ActivityEntry[] {
    return this.activity.forTask(id);
  }

  summary(): ActivitySummary {
    // Eight days of slack covers seven whole local days in any time zone.
    const since = new Date(this.now().getTime() - 8 * 86_400_000).toISOString();
    return { recent: this.activity.recent(8), completions: this.tasks.completionsSince(since) };
  }

  private changeStatus(record: TaskRecord, status: TaskStatus, at: string) {
    const wasCompleted = record.status === 'completed';
    record.status = status;
    record.updatedAt = at;
    record.completedAt = status === 'completed' ? at : null;
    if (status === 'completed') {
      this.tasks.addCompletion(record.id, at, record.dueDate);
      record.nextTaskId ??= this.scheduleNext(record, at);
    } else if (wasCompleted) {
      this.tasks.revertCompletion(record.id, at);
      this.withdrawUntouchedNext(record, at);
    }
    // A finished task has nothing left to remind you about.
    if (status === 'completed' || status === 'cancelled') {
      this.reminders.dismissFiredForTask(record.id, at);
    }
    this.tasks.save(record);
    this.log(record, STATUS_ACTIONS[status], at);
  }

  /**
   * Reopening a repeating task takes back the occurrence its completion created, as long as nobody
   * has changed it. An occurrence that has been worked on stays.
   */
  private withdrawUntouchedNext(record: TaskRecord, at: string) {
    if (!record.nextTaskId) return;
    const next = this.tasks.find(record.nextTaskId);
    if (!next || next.deletedAt) return;
    if (next.status !== 'pending' || next.updatedAt !== next.createdAt) return;
    this.tasks.save({ ...next, deletedAt: at, updatedAt: at });
    record.nextTaskId = null;
  }

  /**
   * Creates the following occurrence of a repeating task. A task keeps at most one, so completing
   * it again never produces duplicates.
   */
  private scheduleNext(record: TaskRecord, at: string): string | null {
    if (!record.recurrence || !record.dueDate) return null;
    const dueDate = nextDueDate(
      record.dueDate,
      record.recurrence,
      record.recurrenceAnchor,
      toDateKey(this.now()),
    );
    // The series has an end date and this occurrence was the last one.
    if (!dueDate) return null;
    const next: TaskRecord = {
      ...record,
      id: randomUUID(),
      status: 'pending',
      dueDate,
      startDate: record.startDate
        ? addDays(dueDate, -daysBetween(record.startDate, record.dueDate))
        : null,
      nextTaskId: null,
      createdAt: at,
      updatedAt: at,
      completedAt: null,
      deletedAt: null,
    };
    this.tasks.insert(next);
    this.tasks.replaceSubtasks(
      next.id,
      this.tasks.subtasks(record.id).map(({ title }) => ({ id: randomUUID(), title, done: false })),
      at,
    );
    // Reminders relative to the deadline carry over; one-off custom times do not.
    syncTaskReminders(this.reminders, next, offsetSpecs(this.reminders, record.id), this.now(), at);
    this.log(next, 'created', at);
    return next.id;
  }

  private fields(input: TaskInput) {
    const {
      title,
      description,
      categoryId,
      projectId,
      priority,
      startDate,
      dueDate,
      dueTime,
      recurrence,
    } = input;
    return {
      title,
      description,
      categoryId,
      projectId,
      priority,
      startDate,
      dueDate,
      dueTime,
      recurrence,
    };
  }

  private require(id: string): TaskRecord {
    const record = this.tasks.find(id);
    if (!record || record.deletedAt) {
      throw new AppError('NOT_FOUND', 'That task no longer exists.');
    }
    return record;
  }

  private requireCategory(id: string | null) {
    if (id && !this.categories.find(id)) {
      throw new AppError('NOT_FOUND', 'That category no longer exists. Choose another.');
    }
  }

  private requireProject(id: string | null) {
    if (id && !this.projects.exists(id)) {
      throw new AppError('NOT_FOUND', 'That project no longer exists. Choose another.');
    }
  }

  private read(id: string): Task {
    return {
      ...toTask(this.require(id), this.tasks.subtasks(id)),
      reminders: this.reminders.forTask(id),
    };
  }

  private log(record: TaskRecord, action: ActivityAction, at: string) {
    this.activity.recordTask(record.id, record.title, action, at);
  }

  private timestamp() {
    return this.now().toISOString();
  }

  private transaction<T>(work: () => T): T {
    return this.db.transaction(work)();
  }
}
