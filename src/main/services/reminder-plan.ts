import { randomUUID } from 'node:crypto';
import { reminderMoment, specKey, type Reminder, type ReminderSpec } from '../../shared/reminders';
import { AppError } from '../errors';
import type { ReminderRepository } from '../repositories/reminder-repository';

interface Due {
  id: string;
  dueDate: string | null;
  dueTime: string | null;
}

/**
 * Makes a task's stored reminders match `specs`, or just re-times them to the task's current due
 * date when `specs` is omitted. Reminders that already exist keep their state, so saving a task
 * never fires or resurrects a reminder. Runs inside the caller's transaction.
 */
export function syncTaskReminders(
  repository: ReminderRepository,
  task: Due,
  specs: ReminderSpec[] | undefined,
  now: Date,
  at: string,
) {
  const existing = repository.forTask(task.id);
  const byKey = new Map(existing.map((reminder) => [specKey(reminder.spec), reminder]));
  const wanted = new Map(
    (specs ?? existing.map((reminder) => reminder.spec)).map((spec) => [specKey(spec), spec]),
  );

  for (const [key, reminder] of byKey) {
    if (!wanted.has(key)) repository.delete(reminder.id);
  }

  for (const [key, spec] of wanted) {
    const moment = reminderMoment(spec, task);
    const found = byKey.get(key);
    if (!moment) {
      // The due date was removed, so reminders relative to it no longer mean anything.
      if (found) repository.delete(found.id);
      continue;
    }
    const fireAt = moment.toISOString();
    if (found) {
      retime(repository, found, spec, fireAt, now, at);
    } else if (moment.getTime() > now.getTime()) {
      repository.insert(
        {
          id: randomUUID(),
          taskId: task.id,
          spec,
          fireAt,
          status: 'pending',
          snoozeCount: 0,
          firedAt: null,
        },
        at,
      );
    } else if (spec.kind === 'custom') {
      throw new AppError('CONFLICT', 'A reminder time has already passed. Choose a later time.');
    }
    // An offset that has already passed for a new reminder is skipped: it could never be useful.
  }
}

function retime(
  repository: ReminderRepository,
  found: Reminder,
  spec: ReminderSpec,
  fireAt: string,
  now: Date,
  at: string,
) {
  if (spec.kind !== 'offset' || found.fireAt === fireAt) return;
  // A snoozed reminder keeps the time the user chose.
  if (found.status === 'pending' && found.snoozeCount > 0) return;
  const future = new Date(fireAt).getTime() > now.getTime();
  if (found.status === 'pending') {
    repository.schedule(found.id, fireAt, 'pending', 0, found.firedAt, at);
  } else if (future) {
    // The deadline moved later, so the reminder is armed again.
    repository.schedule(found.id, fireAt, 'pending', 0, null, at);
  }
}

/** The offset reminders of a task, to carry over to its next occurrence. */
export function offsetSpecs(repository: ReminderRepository, taskId: string): ReminderSpec[] {
  return repository
    .forTask(taskId)
    .map((reminder) => reminder.spec)
    .filter((spec) => spec.kind === 'offset');
}
