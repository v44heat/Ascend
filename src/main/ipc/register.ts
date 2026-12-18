import { app, ipcMain } from 'electron';
import { z } from 'zod';
import { IPC, type AppInfo, type DesktopStatus, type IpcChannel } from '../../shared/ipc';
import { analyticsRangeSchema } from '../../shared/analytics';
import { backupPathSchema } from '../../shared/backup';
import { blockInputSchema } from '../../shared/blocks';
import { searchQuerySchema } from '../../shared/search';
import {
  checkInSchema,
  clearCheckInSchema,
  habitArchiveSchema,
  habitInputSchema,
  habitUpdateSchema,
} from '../../shared/habits';
import { settingsPatchSchema, type Settings } from '../../shared/settings';
import {
  categoryInputSchema,
  categoryUpdateSchema,
  idSchema,
  subtaskToggleSchema,
  taskInputSchema,
  taskStatusChangeSchema,
  taskUpdateSchema,
} from '../../shared/tasks';
import {
  archiveSchema,
  checklistToggleSchema,
  linkTargetProblem,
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
  type OpenLinkResult,
} from '../../shared/projects';
import { snoozeSchema } from '../../shared/reminders';
import type { BackupService } from '../backup/backup-service';
import type { CategoryService } from '../services/category-service';
import type { AnalyticsService } from '../services/analytics-service';
import type { HabitService } from '../services/habit-service';
import type { ProjectService } from '../services/project-service';
import type { ReminderService } from '../services/reminder-service';
import type { SearchService } from '../services/search-service';
import type { SettingsService } from '../services/settings-service';
import type { TaskService } from '../services/task-service';
import type { BlockService } from '../services/block-service';
import type { UpdateService } from '../updater';
import { isTrustedUrl } from '../trusted-origin';
import { AppError } from '../errors';
import { createHandler } from './create-handler';

/** What the main process may do with a saved link. Injected so tests never open anything. */
export interface LinkActions {
  openWeb: (url: string) => Promise<void>;
  showFile: (path: string) => void;
  chooseFile: () => Promise<string | null>;
}

/** What the main process may do with files and windows for backups. Injected so tests open nothing. */
export interface BackupActions {
  /** Asks the person to pick a backup file. Null when they cancel. */
  chooseBackupFile: () => Promise<string | null>;
  /** Asks where to save a file. Null when they cancel. */
  chooseSavePath: (defaultName: string) => Promise<string | null>;
  showFolder: (path: string) => void;
  /** Restarts the application so a staged restore is applied. */
  restart: () => void;
}

interface Dependencies {
  search: SearchService;
  updates: UpdateService;
  blocks: BlockService;
  backup: BackupService;
  backupActions: BackupActions;
  desktopStatus: () => DesktopStatus;
  settings: SettingsService;
  projects: ProjectService;
  habits: HabitService;
  analytics: AnalyticsService;
  links: LinkActions;
  tasks: TaskService;
  categories: CategoryService;
  reminders: ReminderService;
  databasePath: string;
  devServerUrl: string | undefined;
  onSettingsChanged: (settings: Settings) => void;
  /** Called after anything that can change when a reminder is due. */
  onRemindersAffected: () => void;
}

export function registerIpcHandlers(dependencies: Dependencies) {
  const {
    search,
    updates,
    blocks,
    backup,
    backupActions,
    desktopStatus,
    settings,
    projects,
    habits,
    analytics,
    links,
    tasks,
    categories,
    reminders,
    databasePath,
    devServerUrl,
    onSettingsChanged,
    onRemindersAffected,
  } = dependencies;
  const noInput = z.undefined();
  const isTrustedSender = (url: string) => isTrustedUrl(url, devServerUrl);

  function handle<S extends z.ZodType, R>(
    channel: IpcChannel,
    schema: S,
    run: (input: z.output<S>) => R,
  ) {
    const handler = createHandler({ schema, isTrustedSender, run });
    ipcMain.handle(channel, (event, payload: unknown) =>
      handler(event.senderFrame?.url ?? '', payload),
    );
  }

  const changed = (next: Settings) => {
    onSettingsChanged(next);
    return next;
  };

  handle(IPC.settingsGet, noInput, () => settings.get());
  handle(IPC.settingsUpdate, settingsPatchSchema, (patch) => changed(settings.update(patch)));
  handle(IPC.settingsReset, noInput, () => changed(settings.reset()));
  handle(IPC.desktopStatus, noInput, () => desktopStatus());
  handle(IPC.searchQuery, searchQuerySchema, (text) => search.search(text));
  handle(IPC.blocksList, noInput, () => blocks.list());
  handle(IPC.blocksSet, blockInputSchema, (input) => blocks.set(input));
  handle(IPC.blocksClear, idSchema, (taskId) => blocks.clear(taskId));
  // Updates take no input from the window: what is checked, downloaded and installed is fixed by the
  // installed copy's own update settings.
  handle(IPC.updatesStatus, noInput, () => updates.get());
  handle(IPC.updatesCheck, noInput, () => updates.check());
  handle(IPC.updatesDownload, noInput, () => updates.download());
  handle(IPC.updatesInstall, noInput, () => updates.install());

  // Files the person picked in a dialog this session. Only these and the backup folder can be restored.
  const chosenFiles = new Set<string>();
  const restorable = (path: string) => backup.isInFolder(path) || chosenFiles.has(path);
  const stamp = (date: Date) => date.toISOString().slice(0, 10);

  handle(IPC.backupList, noInput, () => backup.list());
  handle(IPC.backupCreate, noInput, () => backup.create());
  handle(IPC.backupSaveCopy, noInput, async () => {
    const path = await backupActions.chooseSavePath(`ascend-backup-${stamp(new Date())}.db`);
    return path ? backup.saveCopyTo(path) : null;
  });
  handle(IPC.backupChoose, noInput, async () => {
    const path = await backupActions.chooseBackupFile();
    if (!path) return null;
    const check = backup.inspect(path);
    if (check.valid) chosenFiles.add(path);
    return check;
  });
  handle(IPC.backupInspect, backupPathSchema, (path) => {
    if (!restorable(path))
      throw new AppError('NOT_FOUND', 'Choose a backup from the list or pick a file.');
    return backup.inspect(path);
  });
  handle(IPC.backupDelete, backupPathSchema, (path) => {
    backup.delete(path);
    return null;
  });
  handle(IPC.backupCheckIntegrity, noInput, () => backup.checkIntegrity());
  handle(IPC.backupInfo, noInput, () => backup.info(databasePath));
  handle(IPC.backupExportInfo, noInput, async () => {
    const path = await backupActions.chooseSavePath(
      `ascend-database-info-${stamp(new Date())}.json`,
    );
    return path ? backup.exportInfo(databasePath, path) : null;
  });
  handle(IPC.backupRestore, backupPathSchema, (path) => {
    if (!restorable(path))
      throw new AppError('NOT_FOUND', 'Choose a backup from the list or pick a file.');
    const started = backup.stageRestore(path);
    // Let the answer reach the window before the application restarts.
    setTimeout(backupActions.restart, 800);
    return started;
  });
  handle(IPC.backupOpenFolder, noInput, () => {
    backupActions.showFolder(backup.folder);
    return null;
  });
  handle(IPC.appGetInfo, noInput, (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    electronVersion: process.versions.electron,
    chromeVersion: process.versions.chrome,
    nodeVersion: process.versions.node,
    platform: process.platform,
    arch: process.arch,
    dataDirectory: app.getPath('userData'),
    databasePath,
    isPackaged: app.isPackaged,
  }));

  /** Runs a change, then lets the scheduler look at the database again. */
  const affecting =
    <A extends unknown[], R>(run: (...args: A) => R) =>
    (...args: A): R => {
      const result = run(...args);
      onRemindersAffected();
      return result;
    };

  handle(IPC.tasksList, noInput, () => ({ tasks: tasks.list(), categories: categories.list() }));
  handle(
    IPC.tasksCreate,
    taskInputSchema,
    affecting((input) => tasks.create(input)),
  );
  handle(
    IPC.tasksUpdate,
    taskUpdateSchema,
    affecting(({ id, input }) => tasks.update(id, input)),
  );
  handle(
    IPC.tasksSetStatus,
    taskStatusChangeSchema,
    affecting(({ id, status }) => tasks.setStatus(id, status)),
  );
  handle(
    IPC.tasksDelete,
    idSchema,
    affecting((id) => tasks.delete(id)),
  );
  handle(
    IPC.tasksRestore,
    idSchema,
    affecting((id) => tasks.restore(id)),
  );
  handle(IPC.tasksToggleSubtask, subtaskToggleSchema, ({ subtaskId, done }) =>
    tasks.toggleSubtask(subtaskId, done),
  );
  handle(IPC.tasksHistory, idSchema, (id) => tasks.history(id));
  handle(IPC.categoriesCreate, categoryInputSchema, (input) => categories.create(input));
  handle(IPC.categoriesUpdate, categoryUpdateSchema, ({ id, input }) =>
    categories.update(id, input),
  );
  handle(IPC.categoriesDelete, idSchema, (id) => categories.delete(id));
  handle(IPC.activitySummary, noInput, () => tasks.summary());

  handle(IPC.remindersSnapshot, noInput, () => reminders.snapshot());
  handle(
    IPC.remindersSnooze,
    snoozeSchema,
    affecting(({ id, minutes }) => reminders.snooze(id, minutes)),
  );
  handle(
    IPC.remindersDismiss,
    idSchema,
    affecting((id) => reminders.dismiss(id)),
  );
  handle(
    IPC.remindersDismissAll,
    noInput,
    affecting(() => reminders.dismissAll()),
  );

  handle(IPC.projectsSnapshot, noInput, () => projects.snapshot());
  handle(IPC.goalsCreate, goalInputSchema, (input) => projects.createGoal(input));
  handle(IPC.goalsUpdate, goalUpdateSchema, ({ id, input }) => projects.updateGoal(id, input));
  handle(IPC.goalsSetArchived, archiveSchema, ({ id, archived }) =>
    projects.setGoalArchived(id, archived),
  );
  handle(IPC.goalsDelete, idSchema, (id) => projects.deleteGoal(id));

  handle(IPC.projectsCreate, projectInputSchema, (input) => projects.createProject(input));
  handle(IPC.projectsUpdate, projectUpdateSchema, ({ id, input }) =>
    projects.updateProject(id, input),
  );
  handle(IPC.projectsSetArchived, archiveSchema, ({ id, archived }) =>
    projects.setProjectArchived(id, archived),
  );
  handle(IPC.projectsDelete, idSchema, (id) => projects.deleteProject(id));
  handle(IPC.projectsHistory, idSchema, (id) => projects.history(id));

  handle(IPC.milestonesCreate, milestoneCreateSchema, ({ projectId, input }) =>
    projects.createMilestone(projectId, input),
  );
  handle(IPC.milestonesUpdate, milestoneUpdateSchema, ({ id, input, override }) =>
    projects.updateMilestone(id, input, override),
  );
  handle(IPC.milestonesSetDone, milestoneDoneSchema, ({ id, done, override }) =>
    projects.setMilestoneDone(id, done, override),
  );
  handle(IPC.milestonesDelete, idSchema, (id) => projects.deleteMilestone(id));
  handle(IPC.milestonesReorder, milestoneReorderSchema, ({ projectId, ids }) =>
    projects.reorderMilestones(projectId, ids),
  );
  handle(IPC.checklistToggle, checklistToggleSchema, ({ itemId, done }) =>
    projects.toggleChecklistItem(itemId, done),
  );

  handle(IPC.templatesSave, saveTemplateSchema, ({ projectId, name, description }) =>
    projects.saveAsTemplate(projectId, name, description),
  );
  handle(IPC.templatesUpdate, updateTemplateSchema, ({ id, name, description }) =>
    projects.updateTemplate(id, name, description),
  );
  handle(IPC.templatesDuplicate, templateIdSchema, (id) => projects.duplicateTemplate(id));
  handle(IPC.templatesDelete, templateIdSchema, (id) => projects.deleteTemplate(id));
  handle(IPC.templatesUse, useTemplateSchema, (request) => projects.createFromTemplate(request));

  // The renderer names a saved link by id. What is opened is read from the database, and only web
  // addresses and file locations that were validated when they were saved can be used.
  handle(IPC.linksOpen, idSchema, async (id): Promise<OpenLinkResult> => {
    const link = projects.findLink(id);
    if (!link) throw new AppError('NOT_FOUND', 'That link no longer exists.');
    if (linkTargetProblem(link.kind, link.target)) {
      throw new AppError('CONFLICT', 'That link is not valid. Edit it and try again.');
    }
    if (link.kind === 'web') await links.openWeb(link.target);
    else links.showFile(link.target);
    return { opened: true };
  });
  handle(IPC.linksChooseFile, noInput, () => links.chooseFile());

  handle(IPC.analyticsReport, analyticsRangeSchema, (range) => analytics.report(range));
  handle(IPC.habitsSnapshot, noInput, () => habits.snapshot());
  handle(IPC.habitsCreate, habitInputSchema, (input) => habits.create(input));
  handle(IPC.habitsUpdate, habitUpdateSchema, ({ id, input }) => habits.update(id, input));
  handle(IPC.habitsSetArchived, habitArchiveSchema, ({ id, archived }) =>
    habits.setArchived(id, archived),
  );
  handle(IPC.habitsDelete, idSchema, (id) => habits.delete(id));
  handle(IPC.habitsCheckIn, checkInSchema, (input) => habits.checkIn(input));
  handle(IPC.habitsClearCheckIn, clearCheckInSchema, ({ habitId, date }) =>
    habits.clearCheckIn(habitId, date),
  );
}
