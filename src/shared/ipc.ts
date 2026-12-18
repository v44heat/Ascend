import type { AnalyticsRange, AnalyticsReport } from './analytics';
import type { CheckInInput, Habit, HabitInput, HabitsSnapshot } from './habits';
import type {
  Goal,
  GoalInput,
  OpenLinkResult,
  Project,
  ProjectHistoryEntry,
  ProjectInput,
  ProjectsSnapshot,
  ProjectTemplate,
  MilestoneInput,
} from './projects';
import type { ReminderNotice, ReminderSnapshot } from './reminders';
import type {
  BackupCheck,
  BackupInfo,
  DatabaseInfo,
  IntegrityReport,
  RestoreStarted,
  SavedFile,
} from './backup';
import type { SearchResult } from './search';
import type { Settings, SettingsPatch } from './settings';
import type { BlockInput, TaskBlock } from './blocks';
import type { UpdateState } from './updates';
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
  desktopStatus: 'desktop:status',
  searchQuery: 'search:query',
  blocksList: 'blocks:list',
  blocksSet: 'blocks:set',
  blocksClear: 'blocks:clear',
  updatesStatus: 'updates:status',
  updatesCheck: 'updates:check',
  updatesDownload: 'updates:download',
  updatesInstall: 'updates:install',
  backupList: 'backup:list',
  backupCreate: 'backup:create',
  backupSaveCopy: 'backup:save-copy',
  backupChoose: 'backup:choose',
  backupInspect: 'backup:inspect',
  backupDelete: 'backup:delete',
  backupCheckIntegrity: 'backup:check-integrity',
  backupInfo: 'backup:info',
  backupExportInfo: 'backup:export-info',
  backupRestore: 'backup:restore',
  backupOpenFolder: 'backup:open-folder',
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
  projectsSnapshot: 'projects:snapshot',
  goalsCreate: 'goals:create',
  goalsUpdate: 'goals:update',
  goalsSetArchived: 'goals:set-archived',
  goalsDelete: 'goals:delete',
  projectsCreate: 'projects:create',
  projectsUpdate: 'projects:update',
  projectsSetArchived: 'projects:set-archived',
  projectsDelete: 'projects:delete',
  projectsHistory: 'projects:history',
  milestonesCreate: 'milestones:create',
  milestonesUpdate: 'milestones:update',
  milestonesSetDone: 'milestones:set-done',
  milestonesDelete: 'milestones:delete',
  milestonesReorder: 'milestones:reorder',
  checklistToggle: 'milestones:toggle-checklist',
  templatesSave: 'templates:save',
  templatesDelete: 'templates:delete',
  templatesUpdate: 'templates:update',
  templatesDuplicate: 'templates:duplicate',
  templatesUse: 'templates:use',
  linksOpen: 'links:open',
  linksChooseFile: 'links:choose-file',
  analyticsReport: 'analytics:report',
  habitsSnapshot: 'habits:snapshot',
  habitsCreate: 'habits:create',
  habitsUpdate: 'habits:update',
  habitsSetArchived: 'habits:set-archived',
  habitsDelete: 'habits:delete',
  habitsCheckIn: 'habits:check-in',
  habitsClearCheckIn: 'habits:clear-check-in',
} as const;

export type IpcChannel = (typeof IPC)[keyof typeof IPC];

/** Messages the main process pushes to the window. They carry no data the window must trust. */
/** What the main process currently manages for the desktop, so Settings can show the truth. */
export interface DesktopStatus {
  /** The shortcut that is registered right now, or null. */
  quickAddShortcut: string | null;
  /** True when the shortcut is switched on but Windows or another program already uses it. */
  quickAddShortcutBlocked: boolean;
  trayActive: boolean;
  /** Starting with Windows only works in an installed copy, not in development. */
  launchAtLoginAvailable: boolean;
  launchAtLoginEnabled: boolean;
}

export const EVENTS = {
  remindersChanged: 'events:reminders-changed',
  navigate: 'events:navigate',
  updatesChanged: 'events:updates-changed',
} as const;

export const NAVIGATION_TARGETS = ['reminders', 'new-task'] as const;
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
  desktop: {
    status: () => Promise<IpcResult<DesktopStatus>>;
  };
  blocks: {
    list: () => Promise<IpcResult<TaskBlock[]>>;
    /** Plans time for a task, or moves the time it already has. */
    set: (input: BlockInput) => Promise<IpcResult<TaskBlock>>;
    clear: (taskId: string) => Promise<IpcResult<null>>;
  };
  updates: {
    status: () => Promise<IpcResult<UpdateState>>;
    /** Asks GitHub whether a newer release exists. Nothing is downloaded. */
    check: () => Promise<IpcResult<UpdateState>>;
    /** Downloads the newer release that a check found. Nothing is installed yet. */
    download: () => Promise<IpcResult<UpdateState>>;
    /** Makes a backup, then closes ASCEND and installs the downloaded release. */
    install: () => Promise<IpcResult<null>>;
    /** Runs whenever the update state changes. Returns a function that stops listening. */
    onChanged: (listener: (state: UpdateState) => void) => () => void;
  };
  search: {
    /** Finds tasks, projects, goals, milestones and habits matching the text. */
    query: (text: string) => Promise<IpcResult<SearchResult[]>>;
  };
  backup: {
    list: () => Promise<IpcResult<BackupInfo[]>>;
    /** Makes a backup in ASCEND's backup folder. */
    create: () => Promise<IpcResult<BackupInfo>>;
    /** Asks where to save a copy, then saves it. The result is null if the person cancels. */
    saveCopy: () => Promise<IpcResult<SavedFile>>;
    /** Asks the person to pick a backup file, then checks it. Null if they cancel. */
    choose: () => Promise<IpcResult<BackupCheck | null>>;
    inspect: (path: string) => Promise<IpcResult<BackupCheck>>;
    delete: (path: string) => Promise<IpcResult<null>>;
    checkIntegrity: () => Promise<IpcResult<IntegrityReport>>;
    info: () => Promise<IpcResult<DatabaseInfo>>;
    exportInfo: () => Promise<IpcResult<SavedFile>>;
    /** Stages a restore and restarts ASCEND to apply it. */
    restore: (path: string) => Promise<IpcResult<RestoreStarted>>;
    openFolder: () => Promise<IpcResult<null>>;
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
  projects: {
    snapshot: () => Promise<IpcResult<ProjectsSnapshot>>;
    create: (input: ProjectInput) => Promise<IpcResult<Project>>;
    update: (id: string, input: ProjectInput) => Promise<IpcResult<Project>>;
    setArchived: (id: string, archived: boolean) => Promise<IpcResult<Project>>;
    delete: (id: string) => Promise<IpcResult<null>>;
    history: (id: string) => Promise<IpcResult<ProjectHistoryEntry[]>>;
  };
  goals: {
    create: (input: GoalInput) => Promise<IpcResult<Goal>>;
    update: (id: string, input: GoalInput) => Promise<IpcResult<Goal>>;
    setArchived: (id: string, archived: boolean) => Promise<IpcResult<Goal>>;
    delete: (id: string) => Promise<IpcResult<null>>;
  };
  milestones: {
    create: (projectId: string, input: MilestoneInput) => Promise<IpcResult<Project>>;
    update: (id: string, input: MilestoneInput, override?: boolean) => Promise<IpcResult<Project>>;
    setDone: (id: string, done: boolean, override?: boolean) => Promise<IpcResult<Project>>;
    delete: (id: string) => Promise<IpcResult<Project>>;
    reorder: (projectId: string, ids: string[]) => Promise<IpcResult<Project>>;
    toggleChecklistItem: (itemId: string, done: boolean) => Promise<IpcResult<Project>>;
  };
  templates: {
    saveProject: (
      projectId: string,
      name: string,
      description: string,
    ) => Promise<IpcResult<ProjectTemplate[]>>;
    update: (
      id: string,
      name: string,
      description: string,
    ) => Promise<IpcResult<ProjectTemplate[]>>;
    duplicate: (id: string) => Promise<IpcResult<ProjectTemplate[]>>;
    delete: (id: string) => Promise<IpcResult<ProjectTemplate[]>>;
    createProject: (request: {
      templateId: string;
      title: string;
      goalId: string | null;
      startDate: string | null;
    }) => Promise<IpcResult<Project>>;
  };
  links: {
    /** Opens a saved web link in the browser, or shows a saved file in its folder. */
    open: (id: string) => Promise<IpcResult<OpenLinkResult>>;
    /** Lets the person pick a file. The path is returned; nothing is read or opened. */
    chooseFile: () => Promise<IpcResult<string | null>>;
  };
  analytics: {
    report: (range: AnalyticsRange) => Promise<IpcResult<AnalyticsReport>>;
  };
  habits: {
    snapshot: () => Promise<IpcResult<HabitsSnapshot>>;
    create: (input: HabitInput) => Promise<IpcResult<Habit>>;
    update: (id: string, input: HabitInput) => Promise<IpcResult<Habit>>;
    setArchived: (id: string, archived: boolean) => Promise<IpcResult<Habit>>;
    delete: (id: string) => Promise<IpcResult<null>>;
    /** Records a day as done or skipped, replacing any earlier record for it. */
    checkIn: (input: CheckInInput) => Promise<IpcResult<null>>;
    clearCheckIn: (habitId: string, date: string) => Promise<IpcResult<null>>;
  };
}

export const TITLE_BAR_HEIGHT = 36;
