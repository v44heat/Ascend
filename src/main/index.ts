import { join } from 'node:path';
import { app, BrowserWindow, dialog, Menu, nativeTheme, powerMonitor } from 'electron';
import { EVENTS, type NavigationTarget } from '../shared/ipc';
import type { Settings } from '../shared/settings';
import { BackgroundController } from './background';
import { openDatabase, type Db } from './db/database';
import { electronNotifier } from './electron-notifier';
import { registerIpcHandlers } from './ipc/register';
import { createLinkActions } from './link-actions';
import { registerAppScheme, serveRenderer } from './protocol';
import { denyWebPermissions, disableSpellCheckerDownloads, hardenApplication } from './security';
import { CategoryRepository } from './repositories/category-repository';
import { SettingsRepository } from './repositories/settings-repository';
import { CategoryService } from './services/category-service';
import { AnalyticsService } from './services/analytics-service';
import { HabitService } from './services/habit-service';
import { ProjectService } from './services/project-service';
import { ReminderScheduler } from './services/reminder-scheduler';
import { ReminderService } from './services/reminder-service';
import { SettingsService } from './services/settings-service';
import { TaskService } from './services/task-service';
import { TrayController } from './tray';
import { createMainWindow } from './window';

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

function openMainWindow(showOnReady = true) {
  const window = createMainWindow({ devServerUrl, isPackaged: app.isPackaged, showOnReady });
  mainWindow = window;
  background?.attach(window);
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

function notifyWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(EVENTS.remindersChanged);
  }
}

async function start() {
  await app.whenReady();

  const databasePath = join(app.getPath('userData'), 'ascend.db');
  database = openDatabase(databasePath);
  const settings = new SettingsService(new SettingsRepository(database));
  settings.importLegacyFile(join(app.getPath('userData'), 'settings.json'));
  nativeTheme.themeSource = settings.get().theme;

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
    setMode: (backgroundMode) => settings.update({ backgroundMode }),
    hasPendingReminders: () => reminders.hasPending(),
    showTray: () => tray.ensure(),
  });
  scheduler = new ReminderScheduler({
    service: reminders,
    notifier: electronNotifier,
    soundEnabled: () => settings.get().notificationSound,
    onFired: notifyWindow,
    onOpen: () => showMainWindow('reminders'),
  });

  const applySettings = (next: Settings) => {
    nativeTheme.themeSource = next.theme;
    if (next.backgroundMode === 'tray') tray.ensure();
    // Starting with Windows only applies to an installed copy, never to development runs.
    if (app.isPackaged && process.platform === 'win32') {
      app.setLoginItemSettings({ openAtLogin: next.launchAtLogin, args: ['--hidden'] });
    }
  };

  registerIpcHandlers({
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

  const hidden = startedHidden;
  if (hidden || settings.get().backgroundMode === 'tray') tray.ensure();
  openMainWindow(!hidden);
  app.on('activate', () => showMainWindow());

  // Reminders that came due while ASCEND was closed are delivered now, then scheduling continues.
  scheduler.start();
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
