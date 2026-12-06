import { join } from 'node:path';
import { app, BrowserWindow, dialog, Menu, nativeTheme } from 'electron';
import { openDatabase, type Db } from './db/database';
import { registerIpcHandlers } from './ipc/register';
import { registerAppScheme, serveRenderer } from './protocol';
import { denyWebPermissions, disableSpellCheckerDownloads, hardenApplication } from './security';
import { CategoryRepository } from './repositories/category-repository';
import { SettingsRepository } from './repositories/settings-repository';
import { CategoryService } from './services/category-service';
import { SettingsService } from './services/settings-service';
import { TaskService } from './services/task-service';
import { createMainWindow } from './window';

// Development-only overrides are ignored by packaged builds.
const devServerUrl = app.isPackaged ? undefined : process.env['ASCEND_DEV_SERVER_URL'];
const dataOverride = app.isPackaged ? undefined : process.env['ASCEND_USER_DATA'];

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

function openMainWindow() {
  mainWindow = createMainWindow({ devServerUrl, isPackaged: app.isPackaged });
  mainWindow.on('closed', () => (mainWindow = null));
}

function focusMainWindow() {
  if (!mainWindow) return openMainWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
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
  registerIpcHandlers({
    settings,
    tasks: new TaskService(database),
    categories: new CategoryService(new CategoryRepository(database)),
    databasePath,
    devServerUrl,
    onSettingsChanged: (next) => (nativeTheme.themeSource = next.theme),
  });

  openMainWindow();
  app.on('activate', focusMainWindow);
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (app.isReady()) focusMainWindow();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  // Closing flushes the write-ahead log into the database file.
  app.on('will-quit', () => database?.close());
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
