import { create } from 'zustand';
import type { ReminderSnapshot } from '../../../shared/reminders';
import { errorMessage, unwrap } from '../lib/api';
import { useTasks } from './tasks';
import { useToasts } from './toasts';

interface ReminderState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  snapshot: ReminderSnapshot;
  load: () => Promise<void>;
  snooze: (id: string, minutes: number) => Promise<boolean>;
  dismiss: (id: string) => Promise<boolean>;
  dismissAll: () => Promise<boolean>;
}

const EMPTY: ReminderSnapshot = { attention: [], upcoming: [], history: [] };

/** A copy of the reminders SQLite holds. The main process fires them; this only displays them. */
export const useReminders = create<ReminderState>((set) => {
  let latest = 0;

  const read = async () => {
    const ticket = ++latest;
    const snapshot = await unwrap(window.ascend.reminders.snapshot());
    if (ticket === latest) set({ snapshot, status: 'ready', error: null });
  };

  const change = async (request: () => Promise<unknown>, failureTitle: string) => {
    try {
      await request();
    } catch (error) {
      useToasts.getState().push({
        tone: 'error',
        title: failureTitle,
        detail: errorMessage(error),
      });
      await read().catch(() => {});
      return false;
    }
    try {
      await read();
    } catch (error) {
      set({ status: 'error', error: `Your change was saved. ${errorMessage(error)}` });
    }
    // Dismissing can also change which tasks show a reminder.
    void useTasks.getState().load();
    return true;
  };

  return {
    status: 'loading',
    error: null,
    snapshot: EMPTY,

    load: async () => {
      try {
        await read();
      } catch (error) {
        set({ status: 'error', error: errorMessage(error) });
      }
    },

    snooze: (id, minutes) =>
      change(() => unwrap(window.ascend.reminders.snooze(id, minutes)), 'Reminder not snoozed'),
    dismiss: (id) =>
      change(() => unwrap(window.ascend.reminders.dismiss(id)), 'Reminder not dismissed'),
    dismissAll: () =>
      change(() => unwrap(window.ascend.reminders.dismissAll()), 'Reminders not dismissed'),
  };
});

export const selectAttentionCount = (state: ReminderState) => state.snapshot.attention.length;
