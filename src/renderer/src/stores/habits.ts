import { create } from 'zustand';
import type { IpcResult } from '../../../shared/ipc';
import type { Habit, HabitInput, HabitLog, LogStatus } from '../../../shared/habits';
import { errorMessage, unwrap } from '../lib/api';
import { useToasts } from './toasts';

interface HabitState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  habits: Habit[];
  logs: HabitLog[];
  load: () => Promise<void>;
  saveHabit: (id: string | null, input: HabitInput) => Promise<Habit | null>;
  setArchived: (habit: Habit, archived: boolean) => Promise<boolean>;
  deleteHabit: (habit: Habit) => Promise<boolean>;
  /** Records a day as done or skipped. */
  checkIn: (habit: Habit, date: string, status: LogStatus, note?: string) => Promise<boolean>;
  clearCheckIn: (habit: Habit, date: string) => Promise<boolean>;
}

/**
 * A renderer-side copy of the habits and their check-ins in SQLite. Every change goes to the main
 * process and the copy is then read back.
 */
export const useHabits = create<HabitState>((set, get) => {
  let latestRead = 0;

  const read = async () => {
    const ticket = ++latestRead;
    const snapshot = await unwrap(window.ascend.habits.snapshot());
    if (ticket === latestRead) set({ ...snapshot, status: 'ready', error: null });
  };

  const push = useToasts.getState;

  const change = async <T>(request: () => Promise<IpcResult<T>>, failureTitle: string) => {
    let data: T;
    try {
      data = await unwrap(request());
    } catch (error) {
      push().push({ tone: 'error', title: failureTitle, detail: errorMessage(error) });
      await read().catch(() => {});
      return null;
    }
    try {
      await read();
    } catch (error) {
      set({ status: 'error', error: `Your change was saved. ${errorMessage(error)}` });
    }
    return { data };
  };

  return {
    status: 'loading',
    error: null,
    habits: [],
    logs: [],

    load: async () => {
      if (get().status === 'error') set({ status: 'loading' });
      try {
        await read();
      } catch (error) {
        set({ status: 'error', error: errorMessage(error) });
      }
    },

    saveHabit: async (id, input) => {
      const result = await change(
        () => (id ? window.ascend.habits.update(id, input) : window.ascend.habits.create(input)),
        'Habit not saved',
      );
      if (result) push().push({ tone: 'success', title: id ? 'Habit saved' : 'Habit added' });
      return result?.data ?? null;
    },

    setArchived: async (habit, archived) => {
      const result = await change(
        () => window.ascend.habits.setArchived(habit.id, archived),
        archived ? 'Habit not archived' : 'Habit not restored',
      );
      if (result) {
        push().push({
          tone: 'info',
          title: archived ? 'Habit archived' : 'Habit restored',
          detail: habit.name,
          ...(archived && {
            action: { label: 'Undo', run: () => void get().setArchived(habit, false) },
          }),
        });
      }
      return result !== null;
    },

    deleteHabit: async (habit) => {
      const result = await change(() => window.ascend.habits.delete(habit.id), 'Habit not deleted');
      if (result) {
        push().push({
          tone: 'info',
          title: 'Habit deleted',
          detail: `${habit.name} and its history were removed.`,
        });
      }
      return result !== null;
    },

    checkIn: async (habit, date, status, note = '') => {
      const result = await change(
        () => window.ascend.habits.checkIn({ habitId: habit.id, date, status, note }),
        'Check-in not saved',
      );
      return result !== null;
    },

    clearCheckIn: async (habit, date) => {
      const result = await change(
        () => window.ascend.habits.clearCheckIn(habit.id, date),
        'Check-in not removed',
      );
      return result !== null;
    },
  };
});
