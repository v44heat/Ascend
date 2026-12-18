import { join } from 'node:path';
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  Menu,
  nativeTheme,
  powerMonitor,
  screen,
  shell,
} from 'electron';
import { EVENTS, type NavigationTarget } from '../shared/ipc';
import { DEFAULT_SETTINGS, type Settings } from '../shared/settings';
import { BackupService } from './backup/backup-service';
import { applyPendingRestore } from './backup/pending-restore';
import { BackgroundController } from './background';
import { openDatabase, type Db } from './db/database';
import { MIGRATIONS } from './db/migrations';
import { electronNotifier } from './electron-notifier';
import { registerIpcHandlers } from './ipc/register';
import { createLinkActions } from './link-actions';
import { registerAppScheme, serveRenderer } from './protocol';
import { denyWebPermissions, disableSpellCheckerDownloads, hardenApplication } from './security';
import { CategoryRepository } from './repositories/category-repository';
import { SettingsRepository } from './repositories/settings-repository';
import { CategoryService } from './services/category-service';
import { AnalyticsService } from './services/analytics-service';
import { BlockService } from './services/block-service';
import { HabitService } from './services/habit-service';
import { ProjectService } from './services/project-service';
import { ReminderScheduler } from './services/reminder-scheduler';
import { ReminderService } from './services/reminder-service';
import { SearchService } from './services/search-service';
import { SettingsService } from './services/settings-service';
import { TaskService } from './services/task-service';
import { createElectronUpdateDriver } from './electron-update-driver';
import { TrayController } from './tray';
import { UpdateService } from './updater';
import { QuickAddShortcutController } from './shortcut';
import { createMainWindow } from './window';
import { fitWindowState, loadWindowState, saveWindowState, type WindowState } from './window-state';

// Development-only overrides are ignored by packaged builds.
const devServerUrl = app.isPackaged ? undefined : process.env['ASCEND_DEV_SERVER_URL'];
const dataOverride = app.isPackaged ? undefined : process.env['ASCEND_USER_DATA'];
/** Set by the Windows login entry, so ASCEND starts in the tray without opening a window. */
const startedHidden = process.argv.includes('--hidden');

app.setName('ASCEND');
app.setAppUserModelId('com.ascend.desktop');
// Development data is kept apart from the data of an installed copy.
app.setPath(
  'userData',
  dataOverride ?? join(app.getPath('appData'), app.isPackaged ? 'ASCEND' : 'ASCEND-dev'),
);

registerAppScheme();
hardenApplication(devServerUrl);

let mainWindow: BrowserWindow | null = null;
let database: Db | null = null;
let scheduler: ReminderScheduler | null = null;
let background: BackgroundController | null = null;
let currentSettings: () => Settings = () => DEFAULT_SETTINGS;

const MIN_SIZE = { width: 940, height: 620 };

function savedWindowState(): WindowState | null {
  if (!currentSettings().rememberWindow) return null;
  const areas = screen.getAllDisplays().map((display) => display.workArea);
  return fitWindowState(loadWindowState(app.getPath('userData')), areas, MIN_SIZE);
}

/** Saves the window's place so the next start opens it where it was. */
function trackWindowState(window: BrowserWindow) {
  let timer: NodeJS.Timeout | undefined;
  const save = () => {
    if (window.isDestroyed() || !currentSettings().rememberWindow) return;
    // A maximised or minimised window reports its restored bounds, which is what we want to keep.
    const bounds = window.getNormalBounds();
    saveWindowState(app.getPath('userData'), { ...bounds, maximized: window.isMaximized() });
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(save, 400);
  };
  window.on('resize', later);
  window.on('move', later);
  window.on('maximize', later);
  window.on('unmaximize', later);
  window.on('close', () => {
    clearTimeout(timer);
    save();
  });
}

function openMainWindow(showOnReady = true) {
  const window = createMainWindow({
    devServerUrl,
    isPackaged: app.isPackaged,
    showOnReady,
    restore: savedWindowState(),
    alwaysOnTop: currentSettings().alwaysOnTop,
  });
  mainWindow = window;
  background?.attach(window);
  trackWindowState(window);
  window.on('closed', () => (mainWindow = null));
}

/** Brings the window forward, creating it if needed, and optionally opens a page. */
function showMainWindow(target?: NavigationTarget) {
  if (!mainWindow) openMainWindow();
  const window = mainWindow;
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
  if (!target) return;
  const send = () => window.webContents.send(EVENTS.navigate, target);
  if (window.webContents.isLoading()) window.webContents.once('did-finish-load', send);
  else send();
}

function sendToWindow(channel: string, payload?: unknown) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}

function notifyWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(EVENTS.remindersChanged);
  }
}

async function start() {
  await app.whenReady();

  // A restore staged before the last shutdown replaces the database before it is opened.
  const restored = applyPendingRestore(app.getPath('userData'), MIGRATIONS.length);
  if (restored.problem) {
    dialog.showErrorBox(
      'Restore not applied',
      `${restored.problem}\n\nASCEND will open your current data.`,
    );
  }

  const databasePath = join(app.getPath('userData'), 'ascend.db');
  database = openDatabase(databasePath);
  const settings = new SettingsService(new SettingsRepository(database));
  settings.importLegacyFile(join(app.getPath('userData'), 'settings.json'));
  nativeTheme.themeSource = settings.get().theme;
  currentSettings = () => settings.get();

  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  denyWebPermissions();
  disableSpellCheckerDownloads();
  serveRenderer(join(__dirname, '../renderer'));

  const reminders = new ReminderService(database);
  const tray = new TrayController({
    open: () => showMainWindow(),
    openReminders: () => showMainWindow('reminders'),
    quit: () => app.quit(),
  });
  background = new BackgroundController({
    getMode: () => settings.get().backgroundMode,
    minimizeToTray: () => settings.get().minimizeToTray,
    setMode: (backgroundMode) => settings.update({ backgroundMode }),
    hasPendingReminders: () => reminders.hasPending(),
    showTray: () => tray.ensure(),
  });
  scheduler = new ReminderScheduler({
    service: reminders,
    notifier: electronNotifier,
    soundEnabled: () => settings.get().notificationSound,
    notificationsEnabled: () => settings.get().notificationsEnabled,
    showDetails: () => settings.get().notificationDetails,
    onFired: notifyWindow,
    onOpen: () => showMainWindow('reminders'),
  });

  // A system-wide shortcut: open ASCEND on a new task from any other program.
  const shortcut = new QuickAddShortcutController(globalShortcut, () => showMainWindow('new-task'));
  app.on('will-quit', () => {
    shortcut.dispose();
    globalShortcut.unregisterAll();
  });

  const backup = new BackupService({
    db: database,
    userDataDir: app.getPath('userData'),
    schemaVersion: MIGRATIONS.length,
    appVersion: app.getVersion(),
  });

  // Updates come from the GitHub release named in the installed copy's own settings, and only an
  // installed Windows copy can use them. Nothing is requested unless the person turns on automatic
  // checks or presses "Check for updates".
  const updates = new UpdateService({
    currentVersion: app.getVersion(),
    unavailableReason:
      app.isPackaged && process.platform === 'win32'
        ? null
        : 'Updates work in the installed Windows app. This copy is not one.',
    createDriver: createElectronUpdateDriver,
    onChange: (state) => sendToWindow(EVENTS.updatesChanged, state),
    // Keep a copy of the data before the program is replaced.
    beforeInstall: () => void backup.create(),
  });
  let automaticChecks = settings.get().checkForUpdates;

  const applySettings = (next: Settings) => {
    if (next.checkForUpdates && !automaticChecks) void updates.check();
    automaticChecks = next.checkForUpdates;
    nativeTheme.themeSource = next.theme;
    shortcut.apply(next.quickAddShortcutEnabled, next.quickAddShortcut);
    mainWindow?.setAlwaysOnTop(next.alwaysOnTop);
    if (next.backgroundMode === 'tray') tray.ensure();
    // Starting with Windows only applies to an installed copy, never to development runs.
    if (app.isPackaged && process.platform === 'win32') {
      app.setLoginItemSettings({ openAtLogin: next.launchAtLogin, args: ['--hidden'] });
    }
  };

  const showOpen = (options: Electron.OpenDialogOptions) =>
    mainWindow ? dialog.showOpenDialog(mainWindow, options) : dialog.showOpenDialog(options);
  const showSave = (options: Electron.SaveDialogOptions) =>
    mainWindow ? dialog.showSaveDialog(mainWindow, options) : dialog.showSaveDialog(options);
  const loginAvailable = app.isPackaged && process.platform === 'win32';
  registerIpcHandlers({
    search: new SearchService(database),
    updates,
    blocks: new BlockService(database),
    backup,
    backupActions: {
      chooseBackupFile: async () => {
        const result = await showOpen({
          title: 'Choose an ASCEND backup',
          properties: ['openFile'],
          filters: [{ name: 'ASCEND backup', extensions: ['db'] }],
        });
        return result.canceled ? null : (result.filePaths[0] ?? null);
      },
      chooseSavePath: async (defaultName) => {
        const result = await showSave({
          title: 'Save a copy',
          defaultPath: join(app.getPath('documents'), defaultName),
          filters: [
            {
              name: defaultName.endsWith('.json') ? 'JSON' : 'ASCEND backup',
              extensions: [defaultName.endsWith('.json') ? 'json' : 'db'],
            },
          ],
        });
        return result.canceled ? null : (result.filePath ?? null);
      },
      showFolder: (path) => void shell.openPath(path),
      restart: () => {
        app.relaunch();
        app.quit();
      },
    },
    desktopStatus: () => ({
      quickAddShortcut: shortcut.status.shortcut,
      quickAddShortcutBlocked: shortcut.status.blocked,
      trayActive: tray.isActive,
      launchAtLoginAvailable: loginAvailable,
      launchAtLoginEnabled: loginAvailable ? app.getLoginItemSettings().openAtLogin : false,
    }),
    settings,
    projects: new ProjectService(database),
    habits: new HabitService(database),
    analytics: new AnalyticsService(database),
    links: createLinkActions(() => mainWindow),
    tasks: new TaskService(database),
    categories: new CategoryService(new CategoryRepository(database)),
    reminders,
    databasePath,
    devServerUrl,
    onSettingsChanged: applySettings,
    onRemindersAffected: () => scheduler?.reconcile(),
  });

  applySettings(settings.get());
  const hidden = startedHidden;
  if (hidden || settings.get().backgroundMode === 'tray') tray.ensure();
  openMainWindow(!hidden);
  app.on('activate', () => showMainWindow());

  // Reminders that came due while ASCEND was closed are delivered now, then scheduling continues.
  scheduler.start();
  // One automatic check a little after start, and only if the person turned them on. The wait keeps
  // it from competing with the window opening.
  if (automaticChecks && !hidden) setTimeout(() => void updates.check(), 15_000).unref();
  // A sleeping computer pauses timers, so look again as soon as it wakes.
  powerMonitor.on('resume', () => scheduler?.reconcile());
  powerMonitor.on('unlock-screen', () => scheduler?.reconcile());
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (app.isReady()) showMainWindow();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  // Closing flushes the write-ahead log into the database file.
  app.on('will-quit', () => {
    scheduler?.stop();
    database?.close();
  });
  start().catch((error: unknown) => {
    console.error('ASCEND failed to start.', error);
    dialog.showErrorBox(
      'ASCEND could not start',
      error instanceof Error
        ? `${error.message}\n\nYour data has not been changed.`
        : String(error),
    );
    app.exit(1);
  });
} else {
  app.quit();
}
