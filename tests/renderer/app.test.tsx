// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { z } from 'zod';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BackupService } from '../../src/main/backup/backup-service';
import { MIGRATIONS } from '../../src/main/db/migrations';
import { openDatabase, type Db } from '../../src/main/db/database';
import { createHandler } from '../../src/main/ipc/create-handler';
import { CategoryRepository } from '../../src/main/repositories/category-repository';
import { CategoryService } from '../../src/main/services/category-service';
import { BlockService } from '../../src/main/services/block-service';
import { blockInputSchema } from '../../src/shared/blocks';
import { useBlocks } from '../../src/renderer/src/stores/blocks';
import { AnalyticsService } from '../../src/main/services/analytics-service';
import { SearchService } from '../../src/main/services/search-service';
import { searchQuerySchema } from '../../src/shared/search';
import { HabitService } from '../../src/main/services/habit-service';
import { ProjectService } from '../../src/main/services/project-service';
import { ReminderService } from '../../src/main/services/reminder-service';
import { TaskService } from '../../src/main/services/task-service';
import { App } from '../../src/renderer/src/App';
import { useAnalytics } from '../../src/renderer/src/stores/analytics';
import { useHabits } from '../../src/renderer/src/stores/habits';
import { useHabitView } from '../../src/renderer/src/stores/habitView';
import { longDate } from '../../src/renderer/src/features/calendar/events';
import { useCalendar } from '../../src/renderer/src/stores/calendar';
import { useOverlays } from '../../src/renderer/src/stores/overlays';
import { TASK_MIME } from '../../src/renderer/src/features/calendar/reschedule';
import { useNavigation } from '../../src/renderer/src/stores/navigation';
import { useProjects } from '../../src/renderer/src/stores/projects';
import { useProjectView } from '../../src/renderer/src/stores/projectView';
import { useSettings } from '../../src/renderer/src/stores/settings';
import { useTasks } from '../../src/renderer/src/stores/tasks';
import { useTaskView } from '../../src/renderer/src/stores/taskView';
import { useToasts } from '../../src/renderer/src/stores/toasts';
import type { AscendApi } from '../../src/shared/ipc';
import {
  archiveSchema,
  checklistToggleSchema,
  goalInputSchema,
  goalUpdateSchema,
  milestoneCreateSchema,
  milestoneDoneSchema,
  milestoneReorderSchema,
  milestoneUpdateSchema,
  projectInputSchema,
  projectUpdateSchema,
  saveTemplateSchema,
  updateTemplateSchema,
  templateIdSchema,
  useTemplateSchema,
} from '../../src/shared/projects';
import {
  checkInSchema,
  clearCheckInSchema,
  habitArchiveSchema,
  habitInputSchema,
  habitUpdateSchema,
} from '../../src/shared/habits';
import { addDays, toDateKey } from '../../src/shared/dates';
import { analyticsRangeSchema } from '../../src/shared/analytics';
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
import { UpdateService, type UpdateDriver } from '../../src/main/updater';
import { useUpdates } from '../../src/renderer/src/stores/updates';
import type { UpdateState } from '../../src/shared/updates';

/** A stand-in for the GitHub updater. Tests choose what the "latest release" is. */
const updateDriver = {
  latest: null as { version: string } | null,
  failWith: null as Error | null,
  installs: 0,
  backups: 0,
};
const fakeDriver: UpdateDriver = {
  check: async () => {
    if (updateDriver.failWith) throw updateDriver.failWith;
    return updateDriver.latest;
  },
  download: async (progress) => progress(50),
  install: () => void (updateDriver.installs += 1),
};

let db: Db;
let service: TaskService;
let reminderService: ReminderService;
let projectService: ProjectService;
let habitService: HabitService;
let blockService: BlockService;
let analyticsService: AnalyticsService;
let searchService: SearchService;
let backupService: BackupService;
let backupDir: string;
/** What the file dialog "returns" next, and how often the app was asked to restart. */
const backupDialog: { choice: string | null; restarts: number } = { choice: null, restarts: 0 };
const openedLinks: string[] = [];

/** The task side of the bridge runs the real validation, services and an in-memory database. */
function createTaskBridge() {
  db = openDatabase(':memory:');
  service = new TaskService(db);
  reminderService = new ReminderService(db);
  projectService = new ProjectService(db);
  habitService = new HabitService(db);
  blockService = new BlockService(db);
  analyticsService = new AnalyticsService(db);
  searchService = new SearchService(db);
  backupDir = mkdtempSync(join(tmpdir(), 'ascend-ui-'));
  backupService = new BackupService({
    db,
    userDataDir: backupDir,
    schemaVersion: MIGRATIONS.length,
    appVersion: '0.7.0',
  });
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
  const p = projectService;
  const projectsSnapshot = call(none, () => p.snapshot());
  const goalCreate = call(goalInputSchema, (input) => p.createGoal(input));
  const goalUpdate = call(goalUpdateSchema, ({ id, input }) => p.updateGoal(id, input));
  const goalArchive = call(archiveSchema, ({ id, archived }) => p.setGoalArchived(id, archived));
  const goalDelete = call(idSchema, (id) => p.deleteGoal(id));
  const projectCreate = call(projectInputSchema, (input) => p.createProject(input));
  const projectUpdate = call(projectUpdateSchema, ({ id, input }) => p.updateProject(id, input));
  const projectArchive = call(archiveSchema, ({ id, archived }) =>
    p.setProjectArchived(id, archived),
  );
  const projectDelete = call(idSchema, (id) => p.deleteProject(id));
  const projectHistory = call(idSchema, (id) => p.history(id));
  const msCreate = call(milestoneCreateSchema, ({ projectId, input }) =>
    p.createMilestone(projectId, input),
  );
  const msUpdate = call(milestoneUpdateSchema, ({ id, input, override }) =>
    p.updateMilestone(id, input, override),
  );
  const msDone = call(milestoneDoneSchema, ({ id, done, override }) =>
    p.setMilestoneDone(id, done, override),
  );
  const msDelete = call(idSchema, (id) => p.deleteMilestone(id));
  const msReorder = call(milestoneReorderSchema, ({ projectId, ids }) =>
    p.reorderMilestones(projectId, ids),
  );
  const checklist = call(checklistToggleSchema, ({ itemId, done }) =>
    p.toggleChecklistItem(itemId, done),
  );
  const tplSave = call(saveTemplateSchema, ({ projectId, name, description }) =>
    p.saveAsTemplate(projectId, name, description),
  );
  const tplUpdate = call(updateTemplateSchema, ({ id, name, description }) =>
    p.updateTemplate(id, name, description),
  );
  const tplDuplicate = call(templateIdSchema, (id) => p.duplicateTemplate(id));
  const tplDelete = call(templateIdSchema, (id) => p.deleteTemplate(id));
  const tplUse = call(useTemplateSchema, (request) => p.createFromTemplate(request));
  const linkOpen = call(idSchema, (id) => {
    openedLinks.push(p.findLink(id)?.target ?? '');
    return { opened: true };
  });
  const chooseFile = call(none, () => null);
  const blocksList = call(none, () => blockService.list());
  const blocksSet = call(blockInputSchema, (input) => blockService.set(input));
  const blocksClear = call(idSchema, (id) => blockService.clear(id));
  const h = habitService;
  const habitsSnapshot = call(none, () => h.snapshot());
  const habitCreate = call(habitInputSchema, (input) => h.create(input));
  const habitUpdate = call(habitUpdateSchema, ({ id, input }) => h.update(id, input));
  const habitArchive = call(habitArchiveSchema, ({ id, archived }) => h.setArchived(id, archived));
  const habitDelete = call(idSchema, (id) => h.delete(id));
  const habitCheckIn = call(checkInSchema, (input) => h.checkIn(input));
  const habitClear = call(clearCheckInSchema, ({ habitId, date }) => h.clearCheckIn(habitId, date));
  return {
    projects: {
      snapshot: () => projectsSnapshot(),
      create: (input) => projectCreate(input),
      update: (id, input) => projectUpdate({ id, input }),
      setArchived: (id, archived) => projectArchive({ id, archived }),
      delete: (id) => projectDelete(id),
      history: (id) => projectHistory(id),
    },
    goals: {
      create: (input) => goalCreate(input),
      update: (id, input) => goalUpdate({ id, input }),
      setArchived: (id, archived) => goalArchive({ id, archived }),
      delete: (id) => goalDelete(id),
    },
    milestones: {
      create: (projectId, input) => msCreate({ projectId, input }),
      update: (id, input, override) => msUpdate({ id, input, override }),
      setDone: (id, done, override) => msDone({ id, done, override }),
      delete: (id) => msDelete(id),
      reorder: (projectId, ids) => msReorder({ projectId, ids }),
      toggleChecklistItem: (itemId, done) => checklist({ itemId, done }),
    },
    templates: {
      saveProject: (projectId, name, description) => tplSave({ projectId, name, description }),
      update: (id, name, description) => tplUpdate({ id, name, description }),
      duplicate: (id) => tplDuplicate(id),
      delete: (id) => tplDelete(id),
      createProject: (request) => tplUse(request),
    },
    links: { open: (id) => linkOpen(id), chooseFile: () => chooseFile() },
    blocks: {
      list: () => blocksList(),
      set: (input) => blocksSet(input),
      clear: (taskId) => blocksClear(taskId),
    },
    habits: {
      snapshot: () => habitsSnapshot(),
      create: (input) => habitCreate(input),
      update: (id, input) => habitUpdate({ id, input }),
      setArchived: (id, archived) => habitArchive({ id, archived }),
      delete: (id) => habitDelete(id),
      checkIn: (input) => habitCheckIn(input),
      clearCheckIn: (habitId, date) => habitClear({ habitId, date }),
    },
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
  } satisfies Pick<
    AscendApi,
    | 'tasks'
    | 'categories'
    | 'activity'
    | 'reminders'
    | 'projects'
    | 'goals'
    | 'milestones'
    | 'templates'
    | 'links'
    | 'habits'
    | 'blocks'
  >;
}

/** A stand-in for the preload bridge that behaves like the main process. */
function createBridge() {
  let stored: Settings = { ...DEFAULT_SETTINGS };
  const ok = <T,>(data: T) => Promise.resolve({ ok: true as const, data });
  const attempt = <T,>(run: () => T) => {
    try {
      return ok(run());
    } catch (error) {
      return Promise.resolve({
        ok: false as const,
        error: { code: 'CONFLICT' as const, message: error instanceof Error ? error.message : '' },
      });
    }
  };
  const updateListeners = new Set<(state: UpdateState) => void>();
  const updateService = new UpdateService({
    currentVersion: '9.9.9',
    unavailableReason: null,
    createDriver: async () => fakeDriver,
    onChange: (state) => updateListeners.forEach((listener) => listener(state)),
    beforeInstall: () => void (updateDriver.backups += 1),
  });
  const updateCall = <R,>(run: () => R | Promise<R>) =>
    createHandler({ schema: z.undefined(), isTrustedSender: () => true, run })('test', undefined);
  return {
    ...createTaskBridge(),
    analytics: {
      report: (range: unknown) =>
        createHandler({
          schema: analyticsRangeSchema,
          isTrustedSender: () => true,
          run: (input) => analyticsService.report(input),
        })('test', range),
    },
    search: {
      query: (text: unknown) =>
        createHandler({
          schema: searchQuerySchema,
          isTrustedSender: () => true,
          run: (input) => searchService.search(input),
        })('test', text),
    },
    updates: {
      status: () => updateCall(() => updateService.get()),
      check: () => updateCall(() => updateService.check()),
      download: () => updateCall(() => updateService.download()),
      install: () => updateCall(() => updateService.install()),
      onChanged: (listener: (state: UpdateState) => void) => {
        updateListeners.add(listener);
        return () => void updateListeners.delete(listener);
      },
    },
    desktop: {
      status: () =>
        ok({
          quickAddShortcut: 'Ctrl+Alt+A',
          quickAddShortcutBlocked: false,
          trayActive: false,
          launchAtLoginAvailable: false,
          launchAtLoginEnabled: false,
        }),
    },
    backup: {
      list: () => attempt(() => backupService.list()),
      create: () => attempt(() => backupService.create()),
      saveCopy: () => ok(null),
      choose: () =>
        attempt(() => (backupDialog.choice ? backupService.inspect(backupDialog.choice) : null)),
      inspect: (path: string) => attempt(() => backupService.inspect(path)),
      delete: (path: string) =>
        attempt(() => {
          backupService.delete(path);
          return null;
        }),
      checkIntegrity: () => attempt(() => backupService.checkIntegrity()),
      info: () => attempt(() => backupService.info(join(backupDir, 'ascend.db'))),
      exportInfo: () => ok(null),
      restore: (path: string) =>
        attempt(() => {
          const started = backupService.stageRestore(path);
          backupDialog.restarts += 1;
          return started;
        }),
      openFolder: () => ok(null),
    },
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
  // Recharts measures its container; jsdom has no layout engine, so give it a minimal observer.
  window.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  bridge = createBridge();
  window.ascend = bridge;
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  useSettings.setState({ status: 'loading', settings: { ...DEFAULT_SETTINGS }, error: null });
  useUpdates.setState({ state: null, busy: false });
  Object.assign(updateDriver, { latest: null, failWith: null, installs: 0, backups: 0 });
  useNavigation.setState({ page: 'overview' });
  useBlocks.setState({ status: 'loading', blocks: [], error: null });
  useToasts.setState({ toasts: [] });
  useTasks.setState({ status: 'loading', tasks: [], categories: [], error: null });
  openedLinks.length = 0;
  useProjects.setState({ status: 'loading', goals: [], projects: [], templates: [], error: null });
  useProjectView.setState({
    projectId: null,
    milestoneId: null,
    showArchived: false,
    pending: null,
  });
  useOverlays.setState({ searching: false, helping: false });
  useCalendar.setState({
    view: 'month',
    anchor: toDateKey(new Date()),
    moved: null,
    layers: { deadline: true, block: true, reminder: true, milestone: true, habit: true },
  });
  useToasts.setState({ toasts: [] });
  useHabits.setState({ status: 'loading', habits: [], logs: [], error: null });
  useAnalytics.setState({
    preset: '30d',
    status: 'idle',
    problem: null,
    error: null,
    report: null,
  });
  useHabitView.setState({ habitId: null, showArchived: false, creating: false });
  useTaskView.getState().clearFilters();
  useTaskView.setState((state) => ({ editor: null, filters: { ...state.filters, view: 'open' } }));
});
afterEach(() => {
  cleanup();
  db.close();
  rmSync(backupDir, { recursive: true, force: true });
  backupDialog.choice = null;
  backupDialog.restarts = 0;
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
    await user.keyboard('{Control>}4{/Control}');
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

  it('opens a page from quick add', async () => {
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'Quick add' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /Goals & projects/ }),
    );
    expect(title()).toHaveTextContent('Goals & Projects');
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
    await user.keyboard('{Control>}3{/Control}');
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
    await user.keyboard('{Control>}2{/Control}');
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
      await user.keyboard('{Control>}4{/Control}');
      const chip = await screen.findByRole('button', { name: /^Submit thesis\. Deadline/ });
      await user.click(chip);
      expect(await screen.findByRole('dialog', { name: 'Edit task' })).toBeInTheDocument();
      expect(within(editor()).getByLabelText('Title')).toHaveValue('Submit thesis');
    });

    it('switches between month, week and day views and hides a layer', async () => {
      service.create(taskInput({ title: 'Pay fees', dueDate: today(), dueTime: '10:00' }));
      const user = await start();
      await user.keyboard('{Control>}4{/Control}');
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
      await user.keyboard('{Control>}7{/Control}');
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
  describe('goals and projects', () => {
    const today = () => {
      const now = new Date();
      const pad = (value: number) => String(value).padStart(2, '0');
      return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    };
    const baseProject = {
      title: 'Dissertation',
      description: '',
      goalId: null,
      priority: 'medium' as const,
      startDate: null,
      dueDate: null,
      weighted: false,
      notes: '',
      links: [],
    };
    const baseMilestone = {
      title: 'Draft',
      description: '',
      instructions: '',
      priority: 'medium' as const,
      dueDate: null,
      weight: 1,
      notes: '',
      checklist: [],
      dependsOn: [],
      links: [],
    };
    /** A project with Research, then Write (waits for Research). */
    const seed = (due: string | null = null) => {
      const created = projectService.createProject(baseProject);
      const first = projectService.createMilestone(created.id, {
        ...baseMilestone,
        title: 'Research',
        dueDate: due,
        checklist: [
          { title: 'Collect sources', done: false },
          { title: 'Read them', done: false },
        ],
      }).milestones[0]!;
      projectService.createMilestone(created.id, {
        ...baseMilestone,
        title: 'Write',
        dependsOn: [first.id],
      });
      return created.id;
    };
    const open = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
      await user.keyboard('{Control>}5{/Control}');
      await user.click(
        await screen.findByRole('button', { name: new RegExp(`^Open project ${name}`) }),
      );
    };

    it('creates a goal, then a project under it', async () => {
      const user = await start();
      await user.keyboard('{Control>}5{/Control}');
      expect(title()).toHaveTextContent('Goals & Projects');
      await user.click((await screen.findAllByRole('button', { name: 'New goal' }))[0]!);
      await user.type(screen.getByLabelText('Title'), 'Graduate');
      await user.click(screen.getByRole('button', { name: 'Add goal' }));
      const goal = await screen.findByRole('region', { name: 'Goal: Graduate' });
      await user.click(within(goal).getByRole('button', { name: 'Project' }));
      await user.type(screen.getByLabelText('Title'), 'Thesis');
      await user.click(screen.getByRole('button', { name: 'Add project' }));
      expect(await screen.findByRole('heading', { name: 'Thesis' })).toBeInTheDocument();
      expect(projectService.snapshot().projects[0]?.goalId).toBe(
        projectService.snapshot().goals[0]?.id,
      );
    });

    it('shows progress and updates it as milestones are completed', async () => {
      seed();
      const user = await start();
      await open(user, 'Dissertation');
      const ring = screen.getByRole('progressbar', { name: 'Project progress' });
      expect(ring).toHaveAttribute('aria-valuenow', '0');
      await user.click(screen.getByRole('button', { name: 'Mark complete' }));
      await vi.waitFor(() =>
        expect(screen.getByRole('progressbar', { name: 'Project progress' })).toHaveAttribute(
          'aria-valuenow',
          '50',
        ),
      );
    });

    it('asks before completing a milestone whose prerequisite is open', async () => {
      seed();
      const user = await start();
      await open(user, 'Dissertation');
      await user.click(screen.getByRole('button', { name: /^Write/ }));
      const complete = screen.getAllByRole('button', { name: 'Mark complete' });
      await user.click(complete[complete.length - 1]!);
      const dialog = await screen.findByRole('dialog', { name: 'Complete anyway?' });
      expect(dialog).toHaveTextContent('waiting for “Research”');
      // Cancelling changes nothing.
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(projectService.snapshot().projects[0]!.milestones[1]!.completedAt).toBeNull();
      await user.click(screen.getAllByRole('button', { name: 'Mark complete' }).at(-1)!);
      await user.click(
        within(await screen.findByRole('dialog', { name: 'Complete anyway?' })).getByRole(
          'button',
          {
            name: 'Complete anyway',
          },
        ),
      );
      await vi.waitFor(() =>
        expect(projectService.snapshot().projects[0]!.milestones[1]!.completedAt).not.toBeNull(),
      );
    });

    it('checks off checklist items and offers to complete the milestone', async () => {
      seed();
      const user = await start();
      await open(user, 'Dissertation');
      await user.click(screen.getByRole('checkbox', { name: 'Collect sources' }));
      await user.click(screen.getByRole('checkbox', { name: 'Read them' }));
      await vi.waitFor(() =>
        expect(screen.getByRole('button', { name: 'Mark milestone complete' })).toBeInTheDocument(),
      );
    });

    it('adds a milestone from the editor', async () => {
      const id = projectService.createProject(baseProject).id;
      const user = await start();
      await open(user, 'Dissertation');
      await user.click(screen.getByRole('button', { name: 'Add milestone' }));
      const dialog = await screen.findByRole('dialog', { name: 'New milestone' });
      await user.type(within(dialog).getByLabelText('Title'), 'Outline');
      await user.type(within(dialog).getByLabelText('New checklist item'), 'List chapters{Enter}');
      await user.click(within(dialog).getByRole('button', { name: 'Add milestone' }));
      await vi.waitFor(() => {
        const milestone = projectService.snapshot().projects.find((item) => item.id === id)!
          .milestones[0];
        expect(milestone?.title).toBe('Outline');
        expect(milestone?.checklist.map((item) => item.title)).toEqual(['List chapters']);
      });
    });

    it('shows milestone deadlines on the calendar and opens the project', async () => {
      seed(today());
      const user = await start();
      await user.keyboard('{Control>}4{/Control}');
      await user.click(await screen.findByRole('button', { name: /^Research\. Milestone/ }));
      expect(title()).toHaveTextContent('Goals & Projects');
      expect(await screen.findByRole('heading', { name: 'Dissertation' })).toBeInTheDocument();
    });

    it('links a task to a project and shows it on the project page', async () => {
      seed();
      const user = await start();
      await user.keyboard('{Control>}n{/Control}');
      await user.type(within(editor()).getByLabelText('Title'), 'Email supervisor');
      await user.selectOptions(within(editor()).getByLabelText('Project'), 'Dissertation');
      await user.click(within(editor()).getByRole('button', { name: 'Add task' }));
      await vi.waitFor(() =>
        expect(service.list()[0]?.projectId).toBe(projectService.snapshot().projects[0]!.id),
      );
      await open(user, 'Dissertation');
      expect(await screen.findByRole('button', { name: /Email supervisor/ })).toBeInTheDocument();
    });

    it('creates a project from a built-in template', async () => {
      const user = await start();
      await user.keyboard('{Control>}5{/Control}');
      await user.click(await screen.findByRole('button', { name: 'From template' }));
      const dialog = await screen.findByRole('dialog', { name: 'New project from a template' });
      await user.click(within(dialog).getByRole('button', { name: /^Research paper/ }));
      await user.type(within(dialog).getByLabelText('Project title'), 'My paper');
      await user.click(within(dialog).getByRole('button', { name: 'Create project' }));
      expect(await screen.findByRole('heading', { name: 'My paper' })).toBeInTheDocument();
      expect(projectService.snapshot().projects[0]!.milestones.length).toBeGreaterThan(3);
    });

    it('lists active projects and their progress on the overview', async () => {
      seed();
      await start();
      const panel = await screen.findByRole('region', { name: 'Goals and projects' });
      expect(await within(panel).findByText('Dissertation')).toBeInTheDocument();
      expect(
        within(panel).getByRole('progressbar', { name: 'Overall project progress' }),
      ).toBeInTheDocument();
    });

    it('opens a saved link through the main process by id only', async () => {
      const created = projectService.createProject({
        ...baseProject,
        links: [{ kind: 'web', label: 'Rubric', target: 'https://example.com/rubric' }],
      });
      const user = await start();
      await open(user, 'Dissertation');
      await user.click(screen.getByRole('button', { name: 'Open: Rubric' }));
      await vi.waitFor(() => expect(openedLinks).toEqual(['https://example.com/rubric']));
      expect(created.links).toHaveLength(1);
    });
  });
  describe('habits', () => {
    const day = (offset: number) =>
      toDateKey(new Date(new Date().setHours(12) + offset * 86_400_000));
    const base = {
      name: 'Read',
      description: '',
      kind: 'daily' as const,
      weekdays: [],
      intervalDays: null,
      weeklyTarget: null,
      startDate: day(-3),
      endDate: null,
    };
    const seed = (overrides: Partial<typeof base> = {}) =>
      habitService.create({ ...base, ...overrides });
    const open = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(
        within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', {
          name: 'My Habits',
        }),
      );
    };
    const row = (name: string) =>
      screen.getByRole('button', { name: `Open habit ${name}` }).closest('li') as HTMLElement;

    it('adds a habit from the form and opens it', async () => {
      const user = await start();
      await open(user);
      await user.click((await screen.findAllByRole('button', { name: 'New habit' }))[0]!);
      const dialog = await screen.findByRole('dialog', { name: 'New habit' });
      await user.type(within(dialog).getByLabelText('Name'), 'Stretch');
      await user.click(within(dialog).getByRole('radio', { name: 'Times a week' }));
      const target = within(dialog).getByLabelText('Times each week');
      await user.clear(target);
      await user.type(target, '4');
      await user.click(within(dialog).getByRole('button', { name: 'Add habit' }));
      expect(await screen.findByRole('heading', { name: 'Stretch' })).toBeInTheDocument();
      expect(habitService.snapshot().habits[0]).toMatchObject({
        name: 'Stretch',
        kind: 'weekly_count',
        weeklyTarget: 4,
      });
    });

    it('explains what is wrong instead of saving', async () => {
      const user = await start();
      await open(user);
      await user.click((await screen.findAllByRole('button', { name: 'New habit' }))[0]!);
      const dialog = await screen.findByRole('dialog', { name: 'New habit' });
      await user.click(within(dialog).getByRole('radio', { name: 'Certain days' }));
      for (const name of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']) {
        await user.click(within(dialog).getByRole('button', { name }));
      }
      await user.click(within(dialog).getByRole('button', { name: 'Add habit' }));
      expect(await within(dialog).findByText('Enter a name.')).toBeInTheDocument();
      expect(within(dialog).getByText('Choose at least one day.')).toBeInTheDocument();
      expect(habitService.snapshot().habits).toEqual([]);
    });

    it('checks a habit off for today and undoes it', async () => {
      const habit = seed();
      const user = await start();
      await open(user);
      await user.click(await screen.findByRole('button', { name: 'Mark Read done for today' }));
      await vi.waitFor(() => expect(habitService.snapshot().logs).toHaveLength(1));
      expect(habitService.snapshot().logs[0]).toMatchObject({
        habitId: habit.id,
        date: day(0),
        status: 'done',
      });
      expect(within(row('Read')).getByText(/Streak 1 day/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Undo today’s check-in for Read' }));
      await vi.waitFor(() => expect(habitService.snapshot().logs).toEqual([]));
    });

    it('keeps the streak when a day is skipped, and counts missed days without making tasks', async () => {
      const habit = seed();
      habitService.checkIn({ habitId: habit.id, date: day(-3), status: 'done', note: '' });
      habitService.checkIn({ habitId: habit.id, date: day(-2), status: 'done', note: '' });
      // day(-1) is missed.
      const user = await start();
      await open(user);
      await user.click(await screen.findByRole('button', { name: 'Skip Read today' }));
      await vi.waitFor(() => expect(within(row('Read')).getByText('Skipped')).toBeInTheDocument());
      // The miss yesterday ended the earlier run; today's skip neither adds nor removes anything.
      expect(within(row('Read')).getByText(/Streak 0 days · best 2/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Open habit Read' }));
      const missed = await screen.findByRole('region', { name: 'Missed days' });
      expect(within(missed).getByText(longDate(day(-1)))).toBeInTheDocument();
      expect(
        within(missed).getByText(/never becomes a task|Nothing here becomes a task/),
      ).toBeInTheDocument();
      expect(service.list()).toEqual([]);
    });

    it('shows streaks and fills in a missed day from the habit calendar', async () => {
      const habit = seed();
      habitService.checkIn({ habitId: habit.id, date: day(-3), status: 'done', note: '' });
      habitService.checkIn({ habitId: habit.id, date: day(-2), status: 'done', note: '' });
      const user = await start();
      await open(user);
      await user.click(await screen.findByRole('button', { name: 'Open habit Read' }));
      const stat = (label: string) => screen.getByText(label).closest('div') as HTMLElement;
      expect(within(stat('Longest streak')).getByText('2 days')).toBeInTheDocument();
      expect(within(stat('Current streak')).getByText('0 days')).toBeInTheDocument();
      // Record the missed day: both streaks become three.
      await user.click(screen.getByRole('button', { name: `${longDate(day(-1))}: not recorded` }));
      const dialog = await screen.findByRole('dialog', { name: new RegExp('Read, ') });
      await user.type(within(dialog).getByLabelText('Note (optional)'), 'Caught up');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await vi.waitFor(() =>
        expect(within(stat('Current streak')).getByText('3 days')).toBeInTheDocument(),
      );
      expect(habitService.snapshot().logs.find((log) => log.date === day(-1))).toMatchObject({
        status: 'done',
        note: 'Caught up',
      });
      expect(
        within(screen.getByRole('region', { name: 'Missed days' })).getByText(
          'Nothing missed so far.',
        ),
      ).toBeInTheDocument();
    });

    it('archives a habit, keeps its history and restores it', async () => {
      const habit = seed();
      habitService.checkIn({ habitId: habit.id, date: day(-1), status: 'done', note: '' });
      const user = await start();
      await open(user);
      await user.click(await screen.findByRole('button', { name: 'Open habit Read' }));
      await user.click(screen.getByRole('button', { name: 'Archive habit' }));
      await vi.waitFor(() => expect(habitService.snapshot().habits[0]?.archived).toBe(true));
      expect(habitService.snapshot().logs).toHaveLength(1);
      await user.click(screen.getByRole('button', { name: 'Restore habit' }));
      await vi.waitFor(() => expect(habitService.snapshot().habits[0]?.archived).toBe(false));
    });

    it('edits a habit and deletes it with its history after confirming', async () => {
      const habit = seed();
      habitService.checkIn({ habitId: habit.id, date: day(-1), status: 'done', note: '' });
      const user = await start();
      await open(user);
      await user.click(await screen.findByRole('button', { name: 'Open habit Read' }));
      await user.click(screen.getByRole('button', { name: 'Edit habit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit habit' });
      const name = within(dialog).getByLabelText('Name');
      await user.clear(name);
      await user.type(name, 'Read more');
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await vi.waitFor(() => expect(habitService.snapshot().habits[0]?.name).toBe('Read more'));
      await user.click(screen.getByRole('button', { name: 'Edit habit' }));
      await user.click(
        within(await screen.findByRole('dialog', { name: 'Edit habit' })).getByRole('button', {
          name: 'Delete',
        }),
      );
      await user.click(await screen.findByRole('button', { name: 'Delete habit' }));
      await vi.waitFor(() => expect(habitService.snapshot()).toEqual({ habits: [], logs: [] }));
    });

    it('shows today’s habits on the overview and checks them off there', async () => {
      seed({ name: 'Plan the day' });
      await start();
      const card = await screen.findByRole('region', { name: 'Habits' });
      expect(await within(card).findByText('Plan the day')).toBeInTheDocument();
      await userEvent.click(
        within(card).getByRole('button', { name: 'Mark Plan the day done for today' }),
      );
      await vi.waitFor(() => expect(habitService.snapshot().logs).toHaveLength(1));
      expect(await within(card).findByText('1 of 1')).toBeInTheDocument();
    });

    it('shows habit days on the calendar and opens the habit', async () => {
      seed({ name: 'Meditate' });
      const user = await start();
      await user.keyboard('{Control>}4{/Control}');
      const chips = await screen.findAllByRole('button', { name: /^Meditate\. Habit/ });
      expect(chips.length).toBeGreaterThan(3);
      // The layer can be hidden.
      const layers = within(screen.getByRole('group', { name: 'Show on calendar' }));
      await user.click(layers.getByRole('button', { name: /Habits$/ }));
      expect(screen.queryAllByRole('button', { name: /^Meditate\. Habit/ })).toHaveLength(0);
      await user.click(layers.getByRole('button', { name: /Habits$/ }));
      await user.click((await screen.findAllByRole('button', { name: /^Meditate\. Habit/ }))[0]!);
      expect(await screen.findByRole('heading', { name: 'Meditate' })).toBeInTheDocument();
      expect(title()).toHaveTextContent('My Habits');
    });

    it('opens the new habit form from Quick add', async () => {
      const user = await start();
      await user.click(screen.getByRole('button', { name: 'Quick add' }));
      await user.click(await screen.findByRole('button', { name: 'New habit' }));
      expect(await screen.findByRole('dialog', { name: 'New habit' })).toBeInTheDocument();
      expect(title()).toHaveTextContent('My Habits');
    });
  });

  describe('analytics', () => {
    const open = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(
        within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', {
          name: 'Analytics',
        }),
      );
    };

    it('separates the selected range from the position right now', async () => {
      const done = service.create(taskInput({ title: 'Ship it', dueDate: toDateKey(new Date()) }));
      service.setStatus(done.id, 'completed');
      service.create(taskInput({ title: 'Still open' }));
      service.create(taskInput({ title: 'Late one', dueDate: '2000-01-01' }));
      const user = await start();
      await open(user);
      const range = await screen.findByRole('region', { name: 'In the selected range' });
      expect(within(range).getByText('Tasks completed').nextSibling).toHaveTextContent('1');
      expect(within(range).getByText('Tasks created').nextSibling).toHaveTextContent('3');
      const now = screen.getByRole('region', { name: 'Right now' });
      expect(within(now).getByText('Open tasks').nextSibling).toHaveTextContent('2');
      expect(within(now).getByText('Overdue').nextSibling).toHaveTextContent('1');
    });

    it('requests a new range from a preset', async () => {
      const user = await start();
      await open(user);
      await screen.findByRole('region', { name: 'Right now' });
      const spy = vi.spyOn(window.ascend.analytics, 'report');
      await user.click(screen.getByRole('radio', { name: '7 days' }));
      await vi.waitFor(() => expect(spy).toHaveBeenCalled());
      const request = spy.mock.calls.at(-1)![0];
      expect(request.from).not.toBeNull();
      await user.click(screen.getByRole('radio', { name: 'All time' }));
      await vi.waitFor(() => expect(spy.mock.calls.at(-1)![0].from).toBeNull());
    });

    it('explains an invalid custom range instead of loading it', async () => {
      const user = await start();
      await open(user);
      await screen.findByRole('region', { name: 'Right now' });
      await user.click(screen.getByRole('radio', { name: 'Custom' }));
      const from = await screen.findByLabelText('From');
      const spy = vi.spyOn(window.ascend.analytics, 'report');
      await user.clear(from);
      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(spy).not.toHaveBeenCalled();
    });

    it('shows the real numbers behind the habit chart', async () => {
      const startDate = toDateKey(new Date(Date.now() - 3 * 86_400_000));
      const habit = habitService.create({
        name: 'Read',
        description: '',
        kind: 'daily',
        weekdays: [],
        intervalDays: null,
        weeklyTarget: null,
        startDate,
        endDate: null,
      });
      habitService.checkIn({
        habitId: habit.id,
        date: toDateKey(new Date()),
        status: 'done',
        note: '',
      });
      const user = await start();
      await open(user);
      const card = (await screen.findByRole('heading', { name: 'Habit consistency' })).closest(
        'section',
      ) as HTMLElement;
      expect(within(card).getAllByRole('cell', { name: /^Read, week of/ }).length).toBeGreaterThan(
        0,
      );
      const table = within(card).getByRole('table', {
        name: 'Habit consistency in the selected range',
      });
      expect(within(table).getByText('1 of 4')).toBeInTheDocument();
    });

    it('shows empty states when nothing has happened yet', async () => {
      const user = await start();
      await open(user);
      expect(await screen.findByText('No projects to compare')).toBeInTheDocument();
      expect(screen.getByText('No habits to report')).toBeInTheDocument();
      expect(screen.getByText('There are no tasks yet.')).toBeInTheDocument();
    });
  });

  describe('backup and restore', () => {
    const openBackup = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(
        within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', {
          name: 'Backup & Restore',
        }),
      );
    };

    it('creates a backup and lists it', async () => {
      service.create(taskInput({ title: 'Precious' }));
      const user = await start();
      await openBackup(user);
      expect(await screen.findByText('No backups yet')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Create backup/ }));
      const list = await screen.findByRole('list', { name: 'Backups' });
      expect(within(list).getAllByRole('listitem')).toHaveLength(1);
      expect(within(list).getByText(/ascend-backup-/)).toBeInTheDocument();
    });

    it('asks for confirmation, saves a safety copy and restarts when restoring', async () => {
      service.create(taskInput({ title: 'Precious' }));
      const user = await start();
      await openBackup(user);
      await user.click(await screen.findByRole('button', { name: /Create backup/ }));
      await user.click(await screen.findByRole('button', { name: /Restore…/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Restore this backup?' });
      expect(
        within(dialog).getByText(/copy of your current data is saved first/),
      ).toBeInTheDocument();
      // Cancelling changes nothing.
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(backupDialog.restarts).toBe(0);
      await user.click(screen.getByRole('button', { name: /Restore…/ }));
      await user.click(await screen.findByRole('button', { name: 'Restore and restart' }));
      expect(await screen.findByText('Restoring your backup')).toBeInTheDocument();
      expect(backupDialog.restarts).toBe(1);
      expect(backupService.list().some((backup) => backup.kind === 'before-restore')).toBe(true);
    });

    it('explains why a chosen file cannot be restored', async () => {
      const bad = join(backupDir, 'not-a-backup.db');
      writeFileSync(bad, 'plain text');
      backupDialog.choice = bad;
      const user = await start();
      await openBackup(user);
      await user.click(await screen.findByRole('button', { name: /Choose a backup file/ }));
      const result = await screen.findByRole('group', { name: 'Chosen file' });
      expect(within(result).getByRole('alert')).toHaveTextContent(/not a database/);
      expect(within(result).queryByRole('button', { name: /Restore/ })).toBeNull();
    });

    it('reports a healthy database and shows its record counts', async () => {
      service.create(taskInput({ title: 'One' }));
      const user = await start();
      await openBackup(user);
      await user.click(await screen.findByRole('button', { name: /Check integrity now/ }));
      expect(await screen.findByText(/No problems found/)).toBeInTheDocument();
      expect(screen.getByText('Tasks').nextSibling).toHaveTextContent('1');
    });
  });

  describe('desktop settings', () => {
    it('saves the accent colour and applies it to the page', async () => {
      const user = await start();
      await user.click(
        within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', {
          name: 'Settings',
        }),
      );
      await user.click(await screen.findByRole('radio', { name: 'Teal' }));
      expect(document.documentElement.dataset['accent']).toBe('teal');
      expect(bridge.settings.update).toHaveBeenCalledWith({ accentColor: 'teal' });
    });

    it('applies the 24-hour clock', async () => {
      const user = await start();
      await user.click(
        within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', {
          name: 'Settings',
        }),
      );
      await user.selectOptions(await screen.findByLabelText('Time format'), '24h');
      expect(bridge.settings.update).toHaveBeenCalledWith({ timeFormat: '24h' });
    });

    it('turns the global shortcut off and reports the saved setting', async () => {
      const user = await start();
      await user.click(
        within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', {
          name: 'Settings',
        }),
      );
      const toggle = await screen.findByRole('switch', { name: 'Quick add from anywhere' });
      await user.click(toggle);
      expect(bridge.settings.update).toHaveBeenCalledWith({ quickAddShortcutEnabled: false });
      expect(screen.getByLabelText('Quick add shortcut')).toBeDisabled();
    });
  });
});

describe('phase 8: search, quick actions and keyboard', () => {
  const todayKey = () => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  };
  const project = {
    title: 'Dissertation',
    description: '',
    goalId: null,
    priority: 'medium' as const,
    startDate: null,
    dueDate: null,
    weighted: false,
    notes: '',
    links: [],
  };

  it('finds a task by its subtask words and opens it', async () => {
    service.create(
      taskInput({
        title: 'Submit thesis',
        subtasks: [{ title: 'Print binder copies', done: false }],
      }),
    );
    const user = await start();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'binder');
    const option = await screen.findByRole('option', { name: /Submit thesis/ });
    expect(option).toHaveTextContent('Tasks');
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Edit task' });
    expect(within(dialog).getByLabelText('Title')).toHaveValue('Submit thesis');
  });

  it('finds a project and opens it on the projects page', async () => {
    projectService.createProject(project);
    const user = await start();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'dissert');
    await user.click(await screen.findByRole('option', { name: /Dissertation/ }));
    expect(await screen.findByRole('heading', { name: 'Dissertation' })).toBeInTheDocument();
  });

  it('says so when nothing matches', async () => {
    const user = await start();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'zzzzqq');
    expect(await screen.findByText(/Nothing matches “zzzzqq”/)).toBeInTheDocument();
  });

  it('starts a new project, goal and habit from quick actions', async () => {
    const user = await start();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'new project{Enter}');
    expect(await screen.findByRole('dialog', { name: /project/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'new goal{Enter}');
    expect(await screen.findByRole('dialog', { name: /goal/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'new habit{Enter}');
    expect(await screen.findByRole('dialog', { name: 'New habit' })).toBeInTheDocument();
  });

  it('creates a backup from the palette and reports it', async () => {
    const user = await start();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'backup now{Enter}');
    expect(await screen.findByText('Backup created')).toBeInTheDocument();
  });

  it('shows the shortcut list from Ctrl+/ and the palette', async () => {
    const user = await start();
    await user.keyboard('{Control>}/{/Control}');
    const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(within(dialog).getByText('Move between tasks')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'shortcuts{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
  });

  it('moves focus to the page title after navigating, and offers a skip link', async () => {
    const user = await start();
    expect(screen.getByRole('link', { name: 'Skip to content' })).toBeInTheDocument();
    await user.keyboard('{Control>}3{/Control}');
    await waitFor(() => expect(title()).toHaveFocus());
  });

  it('moves between tasks with the arrow keys', async () => {
    service.create(taskInput({ title: 'Alpha' }));
    service.create(taskInput({ title: 'Bravo' }));
    const user = await start();
    await user.keyboard('{Control>}3{/Control}');
    const list = await screen.findByRole('list', { name: 'Tasks' });
    const openers = within(list).getAllByRole('button', { name: /^(Alpha|Bravo)/ });
    openers[0]!.focus();
    await user.keyboard('{ArrowDown}');
    expect(openers[1]).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(openers[0]).toHaveFocus();
  });

  it('collapses a repeated toast into a count', () => {
    const { push } = useToasts.getState();
    push({ tone: 'error', title: 'Task not saved', detail: 'Disk full' });
    push({ tone: 'error', title: 'Task not saved', detail: 'Disk full' });
    push({ tone: 'info', title: 'Something else' });
    expect(useToasts.getState().toasts.map((toast) => toast.count)).toEqual([2, 1]);
  });

  it('only renders one page of a very long task list', async () => {
    for (let index = 0; index < 600; index += 1) {
      service.create(taskInput({ title: `Task number ${index}` }));
    }
    const user = await start();
    const began = performance.now();
    await user.keyboard('{Control>}3{/Control}');
    const list = await screen.findByRole('list', { name: 'Tasks' });
    expect(within(list).getAllByRole('listitem').length).toBe(100);
    expect(performance.now() - began).toBeLessThan(5000);
  });

  describe('calendar', () => {
    it('moves a deadline one day with Alt+Right and can undo it', async () => {
      const created = service.create(taskInput({ title: 'Submit thesis', dueDate: todayKey() }));
      const user = await start();
      await user.keyboard('{Control>}4{/Control}');
      const chip = await screen.findByRole('button', { name: /^Submit thesis\. Deadline/ });
      chip.focus();
      await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
      await waitFor(() =>
        expect(service.list().find((item) => item.id === created.id)?.dueDate).not.toBe(todayKey()),
      );
      expect(await screen.findByText('Deadline moved')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Undo' }));
      await waitFor(() =>
        expect(service.list().find((item) => item.id === created.id)?.dueDate).toBe(todayKey()),
      );
    });

    it('reschedules a deadline dropped on another day', async () => {
      const created = service.create(taskInput({ title: 'Pay fees', dueDate: todayKey() }));
      const user = await start();
      await user.keyboard('{Control>}4{/Control}');
      await screen.findByRole('button', { name: /^Pay fees/ });
      await user.click(screen.getByRole('radio', { name: 'Week' }));
      const cells = screen.getAllByRole('gridcell');
      const target = cells.find((cell) => !cell.textContent?.includes('Pay fees'))!;
      const transfer = {
        types: [TASK_MIME],
        getData: (type: string) => (type === TASK_MIME ? created.id : ''),
        dropEffect: 'move',
      };
      fireEvent.dragOver(target, { dataTransfer: transfer });
      fireEvent.drop(target, { dataTransfer: transfer });
      await waitFor(() =>
        expect(service.list().find((item) => item.id === created.id)?.dueDate).not.toBe(todayKey()),
      );
    });

    it('adds a task on a chosen day from the month view', async () => {
      const user = await start();
      await user.keyboard('{Control>}4{/Control}');
      const add = (await screen.findAllByRole('button', { name: /^Add a task on/ }))[0]!;
      await user.click(add);
      const dialog = await screen.findByRole('dialog', { name: /task$/ });
      expect(within(dialog).getByLabelText('Due date')).not.toHaveValue('');
    });
  });

  describe('repeating tasks', () => {
    it('saves chosen weekdays and an end date, with a preview', async () => {
      const user = await start();
      await user.keyboard('{Control>}n{/Control}');
      const dialog = await screen.findByRole('dialog', { name: /task$/ });
      await user.type(within(dialog).getByLabelText('Title'), 'Gym');
      await user.type(within(dialog).getByLabelText('Due date'), '2030-01-07');
      await user.selectOptions(within(dialog).getByLabelText('Repeat'), 'weekly');
      await user.click(within(dialog).getByRole('button', { name: 'Monday' }));
      await user.click(within(dialog).getByRole('button', { name: 'Wednesday' }));
      expect(within(dialog).getByText(/Every week on Mon, Wed/)).toBeInTheDocument();
      await user.type(within(dialog).getByLabelText(/Stop repeating after/), '2030-03-01');
      await user.click(within(dialog).getByRole('button', { name: 'Add task' }));
      await waitFor(() => expect(service.list()).toHaveLength(1));
      expect(service.list()[0]!.recurrence).toEqual({
        frequency: 'weekly',
        interval: 1,
        weekdays: [1, 3],
        until: '2030-03-01',
      });
    });

    it('rejects an end date before the due date', async () => {
      const user = await start();
      await user.keyboard('{Control>}n{/Control}');
      const dialog = await screen.findByRole('dialog', { name: /task$/ });
      await user.type(within(dialog).getByLabelText('Title'), 'Gym');
      await user.type(within(dialog).getByLabelText('Due date'), '2030-01-07');
      await user.selectOptions(within(dialog).getByLabelText('Repeat'), 'daily');
      await user.type(within(dialog).getByLabelText(/Stop repeating after/), '2029-12-01');
      await user.click(within(dialog).getByRole('button', { name: 'Add task' }));
      expect(await screen.findByText('The end date is before the due date.')).toBeInTheDocument();
      expect(service.list()).toHaveLength(0);
    });
  });

  describe('project templates', () => {
    it('duplicates a built-in template, renames the copy and removes it', async () => {
      const user = await start();
      await user.keyboard('{Control>}5{/Control}');
      await user.click(await screen.findByRole('button', { name: 'From template' }));
      const dialog = await screen.findByRole('dialog', { name: 'New project from a template' });
      await user.click(
        within(dialog).getByRole('button', { name: 'Duplicate template Research paper' }),
      );
      await waitFor(() =>
        expect(
          projectService.templates().some((item) => item.name === 'Research paper (copy)'),
        ).toBe(true),
      );
      await user.click(
        await within(dialog).findByRole('button', { name: 'Edit template Research paper (copy)' }),
      );
      const edit = await screen.findByRole('dialog', { name: 'Edit template' });
      const name = within(edit).getByLabelText('Template name');
      await user.clear(name);
      await user.type(name, 'My thesis plan');
      await user.click(within(edit).getByRole('button', { name: 'Save changes' }));
      await waitFor(() =>
        expect(projectService.templates().some((item) => item.name === 'My thesis plan')).toBe(
          true,
        ),
      );
      expect(
        within(dialog).getByRole('list', { name: 'Milestones in this template' }),
      ).toHaveTextContent(/day \d+/);
    });
  });
});

describe('version 1.1: updates', () => {
  const openSettings = async () => {
    const user = await start();
    await user.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', {
        name: 'Settings',
      }),
    );
    await screen.findByRole('heading', { name: 'Updates' });
    return user;
  };

  it('makes no request until the person asks, then reports that the app is current', async () => {
    const check = vi.spyOn(fakeDriver, 'check');
    const user = await openSettings();
    expect(screen.getByText('ASCEND has not looked for updates yet.')).toBeInTheDocument();
    expect(check).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Check for updates' }));
    expect(await screen.findByText(/You have the latest version/)).toBeInTheDocument();
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('downloads only when asked and installs only after a second choice', async () => {
    updateDriver.latest = { version: '10.0.0' };
    const user = await openSettings();
    await user.click(screen.getByRole('button', { name: 'Check for updates' }));
    expect(await screen.findByText(/Version 10\.0\.0 is available/)).toBeInTheDocument();
    expect(updateDriver.installs).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Download update' }));
    expect(await screen.findByText(/Version 10\.0\.0 is downloaded/)).toBeInTheDocument();
    // Downloaded, but nothing is installed and no backup is made until the person chooses.
    expect(updateDriver.installs).toBe(0);
    expect(updateDriver.backups).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Restart and install' }));
    await waitFor(() => expect(updateDriver.installs).toBe(1));
    expect(updateDriver.backups).toBe(1);
  });

  it('marks Settings in the sidebar while an update is waiting', async () => {
    updateDriver.latest = { version: '10.0.0' };
    const user = await openSettings();
    const nav = within(screen.getByRole('navigation', { name: 'Main' }));
    expect(nav.queryByRole('button', { name: 'Settings, an update is available' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Check for updates' }));
    expect(
      await nav.findByRole('button', { name: 'Settings, an update is available' }),
    ).toBeInTheDocument();
  });

  it('explains a failed check in plain words', async () => {
    updateDriver.failWith = new Error('getaddrinfo ENOTFOUND github.com');
    const user = await openSettings();
    await user.click(screen.getByRole('button', { name: 'Check for updates' }));
    expect(await screen.findByText(/Could not reach GitHub/)).toBeInTheDocument();
    expect(screen.queryByText(/ENOTFOUND/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Check for updates' })).toBeEnabled();
  });

  it('saves the start-up check preference, which is off by default', async () => {
    const user = await openSettings();
    const toggle = screen.getByRole('switch', { name: 'Check for updates when ASCEND starts' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await user.click(toggle);
    expect(bridge.settings.update).toHaveBeenCalledWith({ checkForUpdates: true });
  });

  it('says so when this copy cannot update', async () => {
    await openSettings();
    act(() =>
      useUpdates.getState().apply({
        status: 'unavailable',
        currentVersion: '9.9.9',
        version: null,
        percent: 0,
        checkedAt: null,
        message: 'Updates work in the installed Windows app. This copy is not one.',
      }),
    );
    expect(screen.getByText(/Updates work in the installed Windows app/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check for updates' })).toBeNull();
  });

  it('has no accessibility violations on the Updates card', async () => {
    updateDriver.latest = { version: '10.0.0' };
    const user = await openSettings();
    await user.click(screen.getByRole('button', { name: 'Check for updates' }));
    await screen.findByRole('button', { name: 'Download update' });
    const results = await axe.run(document.body);
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});

describe('phase 8: accessibility', () => {
  /** axe checks the rendered page. Colour contrast needs real layout, so it is checked in the browser run. */
  const violations = async () => {
    const result = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });
    return result.violations.map(
      (item) => `${item.id}: ${item.nodes.map((node) => node.target.join(' ')).join(' | ')}`,
    );
  };

  it.each([
    ['1', 'Today'],
    ['2', 'Overview'],
    ['3', 'My Tasks'],
    ['4', 'Calendar'],
    ['5', 'Goals & Projects'],
    ['6', 'My Habits'],
    ['7', 'Reminders'],
    ['8', 'Analytics'],
    ['9', 'Weekly Review'],
    [',', 'Settings'],
  ])('has no detectable violations on page %s (%s)', async (key, name) => {
    service.create(taskInput({ title: 'Submit thesis', dueDate: '2030-01-07' }));
    const user = await start();
    await user.keyboard(`{Control>}${key}{/Control}`);
    await waitFor(() => expect(title()).toHaveTextContent(name));
    await screen.findByRole('main');
    expect(await violations()).toEqual([]);
  });

  it.each([
    ['search', '{Control>}k{/Control}'],
    ['shortcut help', '{Control>}/{/Control}'],
    ['task editor', '{Control>}n{/Control}'],
  ])('has no detectable violations in the %s dialog', async (_name, keys) => {
    const user = await start();
    await user.keyboard(keys);
    await screen.findByRole('dialog');
    expect(await violations()).toEqual([]);
  });
});

describe('version 1.2: daily plan', () => {
  const today = () => toDateKey(new Date());
  const inDays = (days: number) => addDays(today(), days);
  const goTo = async (page: 'Today' | 'Weekly Review') => {
    const user = await start();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    await user.click(within(nav).getByRole('button', { name: page }));
    await screen.findByRole('heading', { level: 1, name: page });
    return user;
  };

  it('lists today’s tasks in a suggested order, with the reason', async () => {
    service.create(taskInput({ title: 'Due now', dueDate: today() }));
    service.create(taskInput({ title: 'Way late', dueDate: inDays(-3) }));
    await goTo('Today');
    const list = await screen.findByRole('list', { name: 'Suggested order' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Way late');
    expect(rows[0]).toHaveTextContent('Overdue by 3 days');
    expect(rows[1]).toHaveTextContent('Due now');
    expect(screen.getByText('1 task has slipped past its deadline.')).toBeInTheDocument();
  });

  it('shows a calm empty state when nothing needs doing', async () => {
    await goTo('Today');
    expect(await screen.findByText('Nothing needs you today')).toBeInTheDocument();
  });

  it('plans time for a task from Today and shows it on the timeline', async () => {
    const created = service.create(taskInput({ title: 'Write essay', dueDate: today() }));
    const user = await goTo('Today');
    await user.click(await screen.findByRole('button', { name: 'Plan time for Write essay' }));
    const dialog = await screen.findByRole('dialog', { name: 'Plan time' });
    fireEvent.change(within(dialog).getByLabelText('Start'), { target: { value: '15:00' } });
    await user.selectOptions(within(dialog).getByLabelText('Length'), '90');
    await user.click(within(dialog).getByRole('button', { name: 'Plan time' }));
    await waitFor(() =>
      expect(blockService.list()).toMatchObject([
        { taskId: created.id, start: '15:00', minutes: 90, date: today() },
      ]),
    );
    const timeline = await screen.findByRole('list', { name: 'Today’s timeline' });
    expect(timeline).toHaveTextContent('15:00–16:30');
    expect(service.list()[0]!.dueDate).toBe(today());
  });

  it('warns when planned time overlaps but still saves it', async () => {
    const a = service.create(taskInput({ title: 'First', dueDate: today() }));
    const b = service.create(taskInput({ title: 'Second', dueDate: today() }));
    blockService.set({ taskId: a.id, date: today(), start: '15:00', minutes: 60 });
    const user = await goTo('Today');
    await user.click(await screen.findByRole('button', { name: 'Plan time for Second' }));
    const dialog = await screen.findByRole('dialog', { name: 'Plan time' });
    fireEvent.change(within(dialog).getByLabelText('Start'), { target: { value: '15:30' } });
    expect(within(dialog).getByRole('status')).toHaveTextContent(/Overlaps First/);
    await user.click(within(dialog).getByRole('button', { name: 'Plan time' }));
    await waitFor(() => expect(blockService.list()).toHaveLength(2));
    expect(blockService.list().some((block) => block.taskId === b.id)).toBe(true);
  });

  it('refuses a block that would run past midnight', async () => {
    service.create(taskInput({ title: 'Late work', dueDate: today() }));
    const user = await goTo('Today');
    await user.click(await screen.findByRole('button', { name: 'Plan time for Late work' }));
    const dialog = await screen.findByRole('dialog', { name: 'Plan time' });
    fireEvent.change(within(dialog).getByLabelText('Start'), { target: { value: '23:30' } });
    await user.selectOptions(within(dialog).getByLabelText('Length'), '60');
    expect(within(dialog).getByRole('button', { name: 'Plan time' })).toBeDisabled();
    expect(within(dialog).getByText(/past midnight/)).toBeInTheDocument();
  });

  it('plans a task by dropping it on an hour of the day view, and moves it with the keyboard', async () => {
    const created = service.create(taskInput({ title: 'Deep work' }));
    const user = await start();
    await user.keyboard('{Control>}4{/Control}');
    await user.click(await screen.findByRole('radio', { name: 'Day' }));
    const tray = await screen.findByRole('list', { name: 'Tasks to plan' });
    expect(tray).toHaveTextContent('Deep work');
    const row = document.querySelector<HTMLElement>('[data-hour="14"]')!;
    const transfer = {
      types: [TASK_MIME],
      getData: (type: string) => (type === TASK_MIME ? created.id : ''),
      dropEffect: 'move',
    };
    fireEvent.dragOver(row, { dataTransfer: transfer });
    fireEvent.drop(row, { dataTransfer: transfer });
    await waitFor(() =>
      expect(blockService.list()).toMatchObject([
        { taskId: created.id, start: '14:00', minutes: 60 },
      ]),
    );
    const chip = await screen.findByRole('button', { name: /^Deep work\. Planned time/ });
    chip.focus();
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    await waitFor(() => expect(blockService.list()[0]!.start).toBe('14:30'));
    await user.keyboard('{Delete}');
    await waitFor(() => expect(blockService.list()).toEqual([]));
  });

  it('lists what slipped and moves one task to tomorrow', async () => {
    const created = service.create(taskInput({ title: 'Send invoice', dueDate: inDays(-2) }));
    const user = await goTo('Weekly Review');
    const list = await screen.findByRole('list', { name: 'Slipped tasks' });
    expect(list).toHaveTextContent('2 days late');
    await user.click(within(list).getByRole('button', { name: 'Move Send invoice to tomorrow' }));
    await waitFor(() =>
      expect(service.list().find((item) => item.id === created.id)?.dueDate).toBe(inDays(1)),
    );
    expect(await screen.findByText('Nothing slipped')).toBeInTheDocument();
  });

  it('moves every slipped task at once and undoes it in one step', async () => {
    const a = service.create(taskInput({ title: 'A', dueDate: inDays(-1) }));
    const b = service.create(taskInput({ title: 'B', dueDate: inDays(-4) }));
    const user = await goTo('Weekly Review');
    await user.click(await screen.findByRole('button', { name: /All to today/ }));
    await waitFor(() =>
      expect(service.list().map((item) => item.dueDate)).toEqual([today(), today()]),
    );
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => {
      const due = (id: string) => service.list().find((item) => item.id === id)?.dueDate;
      expect([due(a.id), due(b.id)]).toEqual([inDays(-1), inDays(-4)]);
    });
  });

  it('offers to plan a missed block again today', async () => {
    const created = service.create(taskInput({ title: 'Study' }));
    blockService.set({ taskId: created.id, date: inDays(1), start: '09:00', minutes: 45 });
    db.prepare('UPDATE task_blocks SET block_date = ? WHERE task_id = ?').run(
      inDays(-2),
      created.id,
    );
    const user = await goTo('Weekly Review');
    await user.click(
      await screen.findByRole('button', { name: 'Move planned time for Study to today' }),
    );
    await waitFor(() =>
      expect(blockService.list()[0]).toMatchObject({ date: today(), minutes: 45 }),
    );
  });

  it('has no accessibility violations on Today and the Weekly Review', async () => {
    service.create(taskInput({ title: 'Due now', dueDate: today() }));
    service.create(taskInput({ title: 'Late', dueDate: inDays(-2) }));
    const user = await goTo('Today');
    await screen.findByRole('list', { name: 'Suggested order' });
    const check = async () =>
      (
        await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      ).violations.map(
        (item) => `${item.id}: ${item.nodes.map((node) => node.target.join(' ')).join(' | ')}`,
      );
    expect(await check()).toEqual([]);
    await user.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', {
        name: 'Weekly Review',
      }),
    );
    await screen.findByRole('list', { name: 'Slipped tasks' });
    expect(await check()).toEqual([]);
  });
});
