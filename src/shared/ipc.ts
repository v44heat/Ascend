import type { ReminderNotice, ReminderSnapshot } from './reminders';
import type { Settings, SettingsPatch } from './settings';
import type {
  ActivityEntry,
  ActivitySummary,
  Category,
  CategoryInput,
  Task,
  TaskInput,
  TaskSnapshot,
  TaskStatus,
} from './tasks';

/** The complete list of IPC channels. Nothing outside this list is reachable from the renderer. */
export const IPC = {
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  settingsReset: 'settings:reset',
  appGetInfo: 'app:get-info',
  tasksList: 'tasks:list',
  tasksCreate: 'tasks:create',
  tasksUpdate: 'tasks:update',
  tasksSetStatus: 'tasks:set-status',
  tasksDelete: 'tasks:delete',
  tasksRestore: 'tasks:restore',
  tasksToggleSubtask: 'tasks:toggle-subtask',
  tasksHistory: 'tasks:history',
  categoriesCreate: 'categories:create',
  categoriesUpdate: 'categories:update',
  categoriesDelete: 'categories:delete',
  activitySummary: 'activity:summary',
  remindersSnapshot: 'reminders:snapshot',
  remindersSnooze: 'reminders:snooze',
  remindersDismiss: 'reminders:dismiss',
  remindersDismissAll: 'reminders:dismiss-all',
} as const;

export type IpcChannel = (typeof IPC)[keyof typeof IPC];

/** Messages the main process pushes to the window. They carry no data the window must trust. */
export const EVENTS = {
  remindersChanged: 'events:reminders-changed',
  navigate: 'events:navigate',
} as const;

export const NAVIGATION_TARGETS = ['reminders'] as const;
export type NavigationTarget = (typeof NAVIGATION_TARGETS)[number];

export type IpcErrorCode = 'INVALID_REQUEST' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'INTERNAL';

export type IpcResult<T> =
  { ok: true; data: T } | { ok: false; error: { code: IpcErrorCode; message: string } };

export interface AppInfo {
  name: string;
  version: string;
  electronVersion: string;
  chromeVersion: string;
  nodeVersion: string;
  platform: string;
  arch: string;
  dataDirectory: string;
  databasePath: string;
  isPackaged: boolean;
}

/** The API exposed on `window.ascend` by the preload script. */
export interface AscendApi {
  platform: string;
  settings: {
    get: () => Promise<IpcResult<Settings>>;
    update: (patch: SettingsPatch) => Promise<IpcResult<Settings>>;
    reset: () => Promise<IpcResult<Settings>>;
  };
  app: {
    getInfo: () => Promise<IpcResult<AppInfo>>;
    /** Runs when a notification is clicked. Returns a function that stops listening. */
    onNavigate: (listener: (target: NavigationTarget) => void) => () => void;
  };
  reminders: {
    snapshot: () => Promise<IpcResult<ReminderSnapshot>>;
    snooze: (id: string, minutes: number) => Promise<IpcResult<ReminderNotice>>;
    dismiss: (id: string) => Promise<IpcResult<ReminderNotice>>;
    dismissAll: () => Promise<IpcResult<null>>;
    /** Runs when a reminder fires or changes in the background. */
    onChanged: (listener: () => void) => () => void;
  };
  tasks: {
    list: () => Promise<IpcResult<TaskSnapshot>>;
    create: (input: TaskInput) => Promise<IpcResult<Task>>;
    update: (id: string, input: TaskInput) => Promise<IpcResult<Task>>;
    setStatus: (id: string, status: TaskStatus) => Promise<IpcResult<Task>>;
    delete: (id: string) => Promise<IpcResult<null>>;
    restore: (id: string) => Promise<IpcResult<Task>>;
    toggleSubtask: (subtaskId: string, done: boolean) => Promise<IpcResult<null>>;
    history: (id: string) => Promise<IpcResult<ActivityEntry[]>>;
  };
  categories: {
    create: (input: CategoryInput) => Promise<IpcResult<Category>>;
    update: (id: string, input: CategoryInput) => Promise<IpcResult<Category>>;
    delete: (id: string) => Promise<IpcResult<null>>;
  };
  activity: {
    summary: () => Promise<IpcResult<ActivitySummary>>;
  };
}

export const TITLE_BAR_HEIGHT = 36;
