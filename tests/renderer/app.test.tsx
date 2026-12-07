// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { openDatabase, type Db } from '../../src/main/db/database';
import { createHandler } from '../../src/main/ipc/create-handler';
import { CategoryRepository } from '../../src/main/repositories/category-repository';
import { CategoryService } from '../../src/main/services/category-service';
import { ReminderService } from '../../src/main/services/reminder-service';
import { TaskService } from '../../src/main/services/task-service';
import { App } from '../../src/renderer/src/App';
import { useNavigation } from '../../src/renderer/src/stores/navigation';
import { useSettings } from '../../src/renderer/src/stores/settings';
import { useTasks } from '../../src/renderer/src/stores/tasks';
import { useTaskView } from '../../src/renderer/src/stores/taskView';
import { useToasts } from '../../src/renderer/src/stores/toasts';
import type { AscendApi } from '../../src/shared/ipc';
import { snoozeSchema } from '../../src/shared/reminders';
import { DEFAULT_SETTINGS, type Settings } from '../../src/shared/settings';
import {
  categoryInputSchema,
  categoryUpdateSchema,
  idSchema,
  subtaskToggleSchema,
  taskInputSchema,
  taskStatusChangeSchema,
  taskUpdateSchema,
} from '../../src/shared/tasks';
import { taskInput } from '../support';

let db: Db;
let service: TaskService;
let reminderService: ReminderService;

/** The task side of the bridge runs the real validation, services and an in-memory database. */
function createTaskBridge() {
  db = openDatabase(':memory:');
  service = new TaskService(db);
  reminderService = new ReminderService(db);
  const categories = new CategoryService(new CategoryRepository(db));
  const call = <S extends z.ZodType, R>(schema: S, run: (input: z.output<S>) => R) => {
    const handler = createHandler({ schema, isTrustedSender: () => true, run });
    return (payload?: unknown) => handler('test', payload);
  };
  const none = z.undefined();
  const list = call(none, () => ({ tasks: service.list(), categories: categories.list() }));
  const create = call(taskInputSchema, (input) => service.create(input));
  const update = call(taskUpdateSchema, ({ id, input }) => service.update(id, input));
  const setStatus = call(taskStatusChangeSchema, ({ id, status }) => service.setStatus(id, status));
  const remove = call(idSchema, (id) => service.delete(id));
  const restore = call(idSchema, (id) => service.restore(id));
  const toggle = call(subtaskToggleSchema, (v) => service.toggleSubtask(v.subtaskId, v.done));
  const history = call(idSchema, (id) => service.history(id));
  const addCategory = call(categoryInputSchema, (input) => categories.create(input));
  const editCategory = call(categoryUpdateSchema, (v) => categories.update(v.id, v.input));
  const removeCategory = call(idSchema, (id) => categories.delete(id));
  const summary = call(none, () => service.summary());
  const snapshot = call(none, () => reminderService.snapshot());
  const snooze = call(snoozeSchema, ({ id, minutes }) => reminderService.snooze(id, minutes));
  const dismiss = call(idSchema, (id) => reminderService.dismiss(id));
  const dismissAll = call(none, () => reminderService.dismissAll());
  return {
    reminders: {
      snapshot: () => snapshot(),
      snooze: (id, minutes) => snooze({ id, minutes }),
      dismiss: (id) => dismiss(id),
      dismissAll: () => dismissAll(),
      onChanged: () => () => {},
    },
    tasks: {
      list: () => list(),
      create: (input) => create(input),
      update: (id, input) => update({ id, input }),
      setStatus: (id, status) => setStatus({ id, status }),
      delete: (id) => remove(id),
      restore: (id) => restore(id),
      toggleSubtask: (subtaskId, done) => toggle({ subtaskId, done }),
      history: (id) => history(id),
    },
    categories: {
      create: (input) => addCategory(input),
      update: (id, input) => editCategory({ id, input }),
      delete: (id) => removeCategory(id),
    },
    activity: { summary: () => summary() },
  } satisfies Pick<AscendApi, 'tasks' | 'categories' | 'activity' | 'reminders'>;
}

/** A stand-in for the preload bridge that behaves like the main process. */
function createBridge() {
  let stored: Settings = { ...DEFAULT_SETTINGS };
  const ok = <T,>(data: T) => Promise.resolve({ ok: true as const, data });
  return {
    ...createTaskBridge(),
    platform: 'win32',
    settings: {
      get: vi.fn(() => ok(stored)),
      update: vi.fn<AscendApi['settings']['update']>((patch) =>
        ok((stored = { ...stored, ...patch } as Settings)),
      ),
      reset: vi.fn(() => ok((stored = { ...DEFAULT_SETTINGS }))),
    },
    app: {
      getInfo: vi.fn(() =>
        ok({
          name: 'ASCEND',
          version: '9.9.9',
          electronVersion: '1',
          chromeVersion: '2',
          nodeVersion: '3',
          platform: 'win32',
          arch: 'x64',
          dataDirectory: 'C:\\data',
          databasePath: 'C:\\data\\ascend.db',
          isPackaged: false,
        }),
      ),
      onNavigate: () => () => {},
    },
  } satisfies AscendApi;
}

let bridge: ReturnType<typeof createBridge>;

beforeEach(() => {
  bridge = createBridge();
  window.ascend = bridge;
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  useSettings.setState({ status: 'loading', settings: { ...DEFAULT_SETTINGS }, error: null });
  useNavigation.setState({ page: 'overview' });
  useToasts.setState({ toasts: [] });
  useTasks.setState({ status: 'loading', tasks: [], categories: [], error: null });
  useTaskView.getState().clearFilters();
  useTaskView.setState((state) => ({ editor: null, filters: { ...state.filters, view: 'open' } }));
});
afterEach(() => {
  cleanup();
  db.close();
});

async function start() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('navigation', { name: 'Main' });
  return user;
}

const title = () => screen.getByRole('heading', { level: 1 });

describe('ASCEND shell', () => {
  it('navigates with the sidebar and keyboard shortcuts', async () => {
    const user = await start();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    await user.click(within(nav).getByRole('button', { name: 'My Tasks' }));
    expect(title()).toHaveTextContent('My Tasks');
    await user.keyboard('{Control>}3{/Control}');
    expect(title()).toHaveTextContent('Calendar');
    await user.keyboard('{Control>},{/Control}');
    expect(title()).toHaveTextContent('Settings');
  });

  it('collapses the sidebar and saves the choice', async () => {
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(bridge.settings.update).toHaveBeenCalledWith({ sidebarCollapsed: true });
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
  });

  it('switches theme from Settings', async () => {
    const user = await start();
    expect(document.documentElement).toHaveClass('dark');
    await user.keyboard('{Control>},{/Control}');
    await user.click(screen.getByRole('radio', { name: 'Light' }));
    expect(document.documentElement).not.toHaveClass('dark');
    expect(bridge.settings.update).toHaveBeenCalledWith({ theme: 'light' });
  });

  it('rolls back and reports a setting that could not be saved', async () => {
    bridge.settings.update.mockResolvedValueOnce({
      ok: false,
      error: { code: 'INTERNAL', message: 'Disk full' },
    });
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Disk full');
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
  });

  it('searches and opens a page from the keyboard', async () => {
    const user = await start();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'analytics{Enter}');
    expect(title()).toHaveTextContent('Analytics');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks before restoring defaults, with Cancel focused', async () => {
    const user = await start();
    await user.keyboard('{Control>},{/Control}');
    await user.click(screen.getByRole('button', { name: 'Restore defaults' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(bridge.settings.reset).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Restore defaults' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Restore defaults' }),
    );
    expect(await screen.findByText('Default preferences restored')).toBeInTheDocument();
    expect(bridge.settings.reset).toHaveBeenCalledOnce();
  });

  it('opens a module from quick add', async () => {
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'Quick add' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Habit/ }));
    expect(title()).toHaveTextContent('My Habits');
  });

  it('shows real application details on About', async () => {
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'About ASCEND' }));
    expect(await screen.findByText('9.9.9')).toBeInTheDocument();
  });

  it('offers a retry when preferences cannot be loaded', async () => {
    bridge.settings.get.mockRejectedValueOnce(new Error('Bridge unavailable'));
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Bridge unavailable');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });
});

describe('tasks', () => {
  const openTasks = async () => {
    const user = await start();
    await user.keyboard('{Control>}2{/Control}');
    return user;
  };
  const editor = () => screen.getByRole('dialog', { name: /task$/ });

  it('adds a task with a subtask and stores it', async () => {
    const user = await openTasks();
    await user.click(await screen.findByRole('button', { name: 'Add a task' }));
    await user.type(within(editor()).getByLabelText('Title'), 'Revise networking');
    await user.selectOptions(within(editor()).getByLabelText('Priority'), 'high');
    await user.type(within(editor()).getByLabelText('New subtask'), 'Read notes{Enter}');
    await user.click(within(editor()).getByRole('button', { name: 'Add task' }));
    expect(await screen.findByRole('list', { name: 'Tasks' })).toHaveTextContent(
      'Revise networking',
    );
    expect(service.list()[0]).toMatchObject({
      priority: 'high',
      subtasks: [{ title: 'Read notes', done: false }],
    });
  });

  it('shows validation messages and saves nothing', async () => {
    const user = await start();
    await user.keyboard('{Control>}n{/Control}');
    await user.click(await screen.findByRole('button', { name: 'Add task' }));
    expect(await screen.findByText('Enter a title.')).toBeInTheDocument();
    expect(service.list()).toHaveLength(0);
  });

  it('warns before discarding typed changes', async () => {
    const user = await start();
    await user.keyboard('{Control>}n{/Control}');
    await user.type(within(editor()).getByLabelText('Title'), 'Draft');
    await user.keyboard('{Escape}');
    const confirm = screen.getByRole('dialog', { name: 'Discard your changes?' });
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(within(editor()).getByLabelText('Title')).toHaveValue('Draft');
  });

  it('edits an existing task', async () => {
    service.create(taskInput({ title: 'Old name', dueDate: '2030-01-01' }));
    const user = await openTasks();
    await user.click(await screen.findByRole('button', { name: /^Old name/ }));
    const title = within(editor()).getByLabelText('Title');
    expect(within(editor()).getByLabelText('Due date')).toHaveValue('2030-01-01');
    await user.clear(title);
    await user.type(title, 'New name{Control>}{Enter}{/Control}');
    expect(await screen.findByRole('button', { name: /^New name/ })).toBeInTheDocument();
    expect(service.list()).toHaveLength(1);
  });

  it('completes a task, shows it on the overview and can undo', async () => {
    service.create(taskInput({ title: 'Submit form' }));
    const user = await openTasks();
    await user.click(await screen.findByRole('button', { name: 'Complete Submit form' }));
    expect(await screen.findByText('No tasks here')).toBeInTheDocument();
    await user.keyboard('{Control>}1{/Control}');
    expect(screen.getByRole('list', { name: 'Task summary' })).toHaveTextContent(
      '1Completed today',
    );
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await vi.waitFor(() => expect(service.list()[0]!.status).toBe('pending'));
  });

  it('confirms deletion and can undo it', async () => {
    service.create(taskInput({ title: 'Temporary' }));
    const user = await openTasks();
    await user.click(await screen.findByRole('button', { name: 'Delete Temporary' }));
    await user.click(screen.getByRole('button', { name: 'Delete task' }));
    expect(await screen.findByText('Add your first task')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('list', { name: 'Tasks' })).toHaveTextContent('Temporary');
  });

  it('filters by search and switches to the board', async () => {
    service.create(taskInput({ title: 'Alpha' }));
    service.create(taskInput({ title: 'Bravo' }));
    const user = await openTasks();
    await user.type(await screen.findByLabelText('Search tasks'), 'brav');
    expect(screen.queryByRole('button', { name: /^Alpha/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Board' }));
    expect(bridge.settings.update).toHaveBeenCalledWith({ taskView: 'board' });
    await user.selectOptions(screen.getByLabelText('Move Bravo'), 'in_progress');
    expect(
      await within(screen.getByRole('region', { name: 'In progress tasks' })).findByText('Bravo'),
    ).toBeInTheDocument();
  });

  it('creates a category from the editor and assigns it', async () => {
    const user = await start();
    await user.keyboard('{Control>}n{/Control}');
    await user.type(within(editor()).getByLabelText('Title'), 'Lab');
    await user.click(screen.getByRole('button', { name: 'Manage categories' }));
    await user.type(screen.getByLabelText('New category name'), 'University{Enter}');
    await user.click(await screen.findByRole('button', { name: 'Done' }));
    await user.selectOptions(within(editor()).getByLabelText('Category'), 'University');
    await user.click(within(editor()).getByRole('button', { name: 'Add task' }));
    await vi.waitFor(() => expect(service.list()[0]?.categoryId).toBeTruthy());
  });

  it('opens a new task from search', async () => {
    const user = await start();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'new task{Enter}');
    expect(await screen.findByRole('dialog', { name: 'New task' })).toBeInTheDocument();
    expect(within(editor()).getByLabelText('Title')).toHaveFocus();
  });

  it('does not report a stored change as failed when the refresh fails', async () => {
    const user = await openTasks();
    await user.keyboard('{Control>}n{/Control}');
    await user.type(within(editor()).getByLabelText('Title'), 'Stored once');
    vi.spyOn(bridge.tasks, 'list').mockRejectedValueOnce(new Error('Read failed'));
    await user.click(within(editor()).getByRole('button', { name: 'Add task' }));
    expect(await screen.findByText(/Your change was saved/)).toBeInTheDocument();
    expect(screen.queryByText('Task not saved')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(service.list()).toHaveLength(1);
  });

  it('copes with deleting the category chosen in the editor and filter', async () => {
    const user = await openTasks();
    await user.keyboard('{Control>}n{/Control}');
    await user.type(within(editor()).getByLabelText('Title'), 'Essay');
    await user.click(screen.getByRole('button', { name: 'Manage categories' }));
    await user.type(screen.getByLabelText('New category name'), 'Temp{Enter}');
    await user.click(await screen.findByRole('button', { name: 'Done' }));
    await user.selectOptions(within(editor()).getByLabelText('Category'), 'Temp');
    useTaskView.getState().setFilters({ category: useTasks.getState().categories[0]!.id });
    await user.click(screen.getByRole('button', { name: 'Manage categories' }));
    await user.click(screen.getByRole('button', { name: 'Delete Temp' }));
    await user.click(screen.getByRole('button', { name: 'Delete category' }));
    await vi.waitFor(() => expect(useTaskView.getState().filters.category).toBe('any'));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(within(editor()).getByRole('button', { name: 'Add task' }));
    await vi.waitFor(() => expect(service.list()[0]?.categoryId).toBeNull());
  });
  describe('calendar and reminders', () => {
    const today = () => {
      const now = new Date();
      const pad = (value: number) => String(value).padStart(2, '0');
      return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    };

    it('shows a deadline on the calendar and opens its task', async () => {
      service.create(taskInput({ title: 'Submit thesis', dueDate: today() }));
      const user = await start();
      await user.keyboard('{Control>}3{/Control}');
      const chip = await screen.findByRole('button', { name: /^Submit thesis\. Deadline/ });
      await user.click(chip);
      expect(await screen.findByRole('dialog', { name: 'Edit task' })).toBeInTheDocument();
      expect(within(editor()).getByLabelText('Title')).toHaveValue('Submit thesis');
    });

    it('switches between month, week and day views and hides a layer', async () => {
      service.create(taskInput({ title: 'Pay fees', dueDate: today(), dueTime: '10:00' }));
      const user = await start();
      await user.keyboard('{Control>}3{/Control}');
      await screen.findByRole('button', { name: /^Pay fees/ });
      for (const view of ['Week', 'Day', 'Month']) {
        await user.click(screen.getByRole('radio', { name: view }));
        expect(screen.getByRole('button', { name: /^Pay fees/ })).toBeInTheDocument();
      }
      await user.click(screen.getByRole('button', { name: 'Deadlines' }));
      expect(screen.queryByRole('button', { name: /^Pay fees/ })).not.toBeInTheDocument();
    });

    it('lists a reminder that went off, then snoozes and dismisses it', async () => {
      const first = service.create(
        taskInput({
          title: 'Call the registrar',
          dueDate: today(),
          dueTime: '23:59',
          reminders: [{ kind: 'offset', offsetMinutes: 0 }],
        }),
      );
      const second = service.create(
        taskInput({
          title: 'Email supervisor',
          dueDate: today(),
          dueTime: '23:58',
          reminders: [{ kind: 'offset', offsetMinutes: 0 }],
        }),
      );
      db.prepare("UPDATE reminders SET status = 'fired', fire_at = ? WHERE task_id IN (?, ?)").run(
        new Date(Date.now() - 60_000).toISOString(),
        first.id,
        second.id,
      );
      const user = await start();
      await user.keyboard('{Control>}6{/Control}');
      expect(title()).toHaveTextContent('Reminders');

      await user.click(await screen.findByRole('button', { name: 'Snooze Call the registrar' }));
      const choices = screen.getByRole('group', { name: 'Snooze Call the registrar for' });
      await user.click(within(choices).getAllByRole('button')[0]!);
      await vi.waitFor(() => {
        const row = db
          .prepare('SELECT status, snooze_count AS n FROM reminders WHERE task_id = ?')
          .get(first.id) as {
          status: string;
          n: number;
        };
        expect(row).toEqual({ status: 'pending', n: 1 });
      });

      await user.click(await screen.findByRole('button', { name: 'Dismiss Email supervisor' }));
      await vi.waitFor(() => {
        const row = db.prepare('SELECT status FROM reminders WHERE task_id = ?').get(second.id) as {
          status: string;
        };
        expect(row.status).toBe('dismissed');
      });
    });

    it('adds several reminders to a task from the editor', async () => {
      const user = await start();
      await user.keyboard('{Control>}n{/Control}');
      await user.type(within(editor()).getByLabelText('Title'), 'Hand in form');
      const due = new Date(Date.now() + 3 * 86_400_000);
      const pad = (value: number) => String(value).padStart(2, '0');
      const key = `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`;
      await user.type(within(editor()).getByLabelText('Due date'), key);
      await user.type(within(editor()).getByLabelText('Due time'), '12:00');
      await user.click(within(editor()).getByRole('button', { name: '1 hour before' }));
      await user.click(within(editor()).getByRole('button', { name: '1 day before' }));
      await user.type(within(editor()).getByLabelText('Reminder date'), key);
      await user.type(within(editor()).getByLabelText('Reminder time'), '08:30');
      // The reminder picker comes before the subtask list, so its Add button is first.
      await user.click(within(editor()).getAllByRole('button', { name: 'Add' })[0]!);
      await user.click(within(editor()).getByRole('button', { name: 'Add task' }));
      // A new task starts with the default "at the deadline" reminder.
      await vi.waitFor(() => {
        const specs = service.list()[0]?.reminders.map((item) => item.spec) ?? [];
        expect(specs).toHaveLength(4);
        expect(
          specs
            .filter((spec) => spec.kind === 'offset')
            .map((spec) => spec.offsetMinutes)
            .sort((a, b) => a - b),
        ).toEqual([0, 60, 1440]);
        expect(specs.filter((spec) => spec.kind === 'custom')).toHaveLength(1);
      });
    });
  });
});
