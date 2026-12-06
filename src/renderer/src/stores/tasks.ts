import { create } from 'zustand';
import type { IpcResult } from '../../../shared/ipc';
import type {
  ActivitySummary,
  Category,
  CategoryInput,
  Task,
  TaskInput,
  TaskStatus,
} from '../../../shared/tasks';
import { errorMessage, unwrap } from '../lib/api';
import { useToasts } from './toasts';

interface TaskState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  tasks: Task[];
  categories: Category[];
  activity: ActivitySummary;
  load: () => Promise<void>;
  save: (id: string | null, input: TaskInput) => Promise<boolean>;
  setStatus: (task: Task, status: TaskStatus) => Promise<boolean>;
  remove: (task: Task) => Promise<boolean>;
  toggleSubtask: (subtaskId: string, done: boolean) => Promise<boolean>;
  saveCategory: (id: string | null, input: CategoryInput) => Promise<boolean>;
  deleteCategory: (id: string) => Promise<boolean>;
}

const EMPTY_ACTIVITY: ActivitySummary = { recent: [], completions: [] };

/**
 * A renderer-side copy of what SQLite holds. Every change goes to the main process and the copy
 * is then read back, so the screen never shows a state the database does not have.
 */
export const useTasks = create<TaskState>((set, get) => {
  let latestRead = 0;

  const read = async () => {
    const ticket = ++latestRead;
    const [snapshot, activity] = await Promise.all([
      unwrap(window.ascend.tasks.list()),
      unwrap(window.ascend.activity.summary()),
    ]);
    // A slower, older read must not overwrite a newer one.
    if (ticket === latestRead) set({ ...snapshot, activity, status: 'ready', error: null });
  };

  const push = useToasts.getState;

  /** Runs one change, refreshes, and reports a failure. */
  const change = async <T>(request: () => Promise<IpcResult<T>>, failureTitle: string) => {
    let data: T;
    try {
      data = await unwrap(request());
    } catch (error) {
      push().push({ tone: 'error', title: failureTitle, detail: errorMessage(error) });
      await read().catch(() => {});
      return null;
    }
    // The change is stored. A failed refresh must not be reported as a failed change, or the
    // user would repeat it.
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
    tasks: [],
    categories: [],
    activity: EMPTY_ACTIVITY,

    load: async () => {
      if (get().status === 'error') set({ status: 'loading' });
      try {
        await read();
      } catch (error) {
        set({ status: 'error', error: errorMessage(error) });
      }
    },

    save: async (id, input) => {
      const result = await change(
        () => (id ? window.ascend.tasks.update(id, input) : window.ascend.tasks.create(input)),
        'Task not saved',
      );
      if (result) push().push({ tone: 'success', title: id ? 'Task saved' : 'Task added' });
      return result !== null;
    },

    setStatus: async (task, status) => {
      const result = await change(
        () => window.ascend.tasks.setStatus(task.id, status),
        'Status not changed',
      );
      if (result && status === 'completed') {
        push().push({
          tone: 'success',
          title: 'Task completed',
          detail: task.recurrence ? 'The next occurrence is on your list.' : task.title,
          action: { label: 'Undo', run: () => void get().setStatus(result.data, task.status) },
        });
      }
      return result !== null;
    },

    remove: async (task) => {
      const result = await change(() => window.ascend.tasks.delete(task.id), 'Task not deleted');
      if (result) {
        push().push({
          tone: 'info',
          title: 'Task deleted',
          detail: task.title,
          action: {
            label: 'Undo',
            run: () => void change(() => window.ascend.tasks.restore(task.id), 'Not restored'),
          },
        });
      }
      return result !== null;
    },

    toggleSubtask: async (subtaskId, done) =>
      (await change(
        () => window.ascend.tasks.toggleSubtask(subtaskId, done),
        'Subtask not changed',
      )) !== null,

    saveCategory: async (id, input) =>
      (await change(
        () =>
          id ? window.ascend.categories.update(id, input) : window.ascend.categories.create(input),
        'Category not saved',
      )) !== null,

    deleteCategory: async (id) =>
      (await change(() => window.ascend.categories.delete(id), 'Category not deleted')) !== null,
  };
});
