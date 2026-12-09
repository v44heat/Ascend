import { randomUUID } from 'node:crypto';
import { toDateKey } from '../../shared/dates';
import {
  HABIT_LIMITS,
  type Habit,
  type HabitInput,
  type HabitsSnapshot,
} from '../../shared/habits';
import type { CheckInInput } from '../../shared/habits';
import type { Db } from '../db/database';
import { AppError } from '../errors';
import { HabitRepository } from '../repositories/habit-repository';

export class HabitService {
  private readonly repository: HabitRepository;

  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.repository = new HabitRepository(db);
  }

  snapshot(): HabitsSnapshot {
    return { habits: this.repository.list(), logs: this.repository.logs() };
  }

  create(input: HabitInput): Habit {
    return this.transaction(() => {
      if (this.repository.count() >= HABIT_LIMITS.habits) {
        throw new AppError('CONFLICT', `You can keep up to ${HABIT_LIMITS.habits} habits.`);
      }
      const id = randomUUID();
      this.repository.insert(id, input, this.timestamp());
      return this.require(id);
    });
  }

  update(id: string, input: HabitInput): Habit {
    return this.transaction(() => {
      this.require(id);
      this.repository.update(id, input, this.timestamp());
      return this.require(id);
    });
  }

  setArchived(id: string, archived: boolean): Habit {
    return this.transaction(() => {
      const habit = this.require(id);
      if (habit.archived !== archived) this.repository.setArchived(id, archived, this.timestamp());
      return this.require(id);
    });
  }

  /** Removes the habit and its whole history. */
  delete(id: string): null {
    return this.transaction(() => {
      this.require(id);
      this.repository.delete(id);
      return null;
    });
  }

  /**
   * Records a day as done or skipped, replacing any earlier record for that day. Earlier days can
   * be filled in, but the future cannot be checked off, and a day outside the habit's dates is
   * refused.
   */
  checkIn(input: CheckInInput): null {
    return this.transaction(() => {
      const habit = this.require(input.habitId);
      this.requireInRange(habit, input.date);
      if (habit.kind === 'weekly_count' && input.status === 'skipped') {
        throw new AppError('CONFLICT', 'Skipping does not apply to a times-a-week habit.');
      }
      this.repository.upsertLog(habit.id, input.date, input.status, input.note, this.timestamp());
      return null;
    });
  }

  /** Removes the record for a day, so it is simply not recorded. */
  clearCheckIn(habitId: string, date: string): null {
    return this.transaction(() => {
      this.require(habitId);
      this.repository.deleteLog(habitId, date);
      return null;
    });
  }

  private requireInRange(habit: Habit, date: string) {
    if (date > toDateKey(this.now())) {
      throw new AppError('CONFLICT', 'A day that has not happened yet cannot be checked off.');
    }
    if (date < habit.startDate || (habit.endDate !== null && date > habit.endDate)) {
      throw new AppError('CONFLICT', 'That day is outside this habit’s start and end dates.');
    }
  }

  private require(id: string): Habit {
    const habit = this.repository.find(id);
    if (!habit) throw new AppError('NOT_FOUND', 'That habit no longer exists.');
    return habit;
  }

  private timestamp() {
    return this.now().toISOString();
  }

  private transaction<T>(work: () => T): T {
    return this.db.transaction(work)();
  }
}
