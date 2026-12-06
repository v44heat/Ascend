import { app, ipcMain } from 'electron';
import { z } from 'zod';
import { IPC, type AppInfo, type IpcChannel } from '../../shared/ipc';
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
import type { CategoryService } from '../services/category-service';
import type { SettingsService } from '../services/settings-service';
import type { TaskService } from '../services/task-service';
import { isTrustedUrl } from '../trusted-origin';
import { createHandler } from './create-handler';

interface Dependencies {
  settings: SettingsService;
  tasks: TaskService;
  categories: CategoryService;
  databasePath: string;
  devServerUrl: string | undefined;
  onSettingsChanged: (settings: Settings) => void;
}

export function registerIpcHandlers(dependencies: Dependencies) {
  const { settings, tasks, categories, databasePath, devServerUrl, onSettingsChanged } =
    dependencies;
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

  handle(IPC.tasksList, noInput, () => ({ tasks: tasks.list(), categories: categories.list() }));
  handle(IPC.tasksCreate, taskInputSchema, (input) => tasks.create(input));
  handle(IPC.tasksUpdate, taskUpdateSchema, ({ id, input }) => tasks.update(id, input));
  handle(IPC.tasksSetStatus, taskStatusChangeSchema, ({ id, status }) =>
    tasks.setStatus(id, status),
  );
  handle(IPC.tasksDelete, idSchema, (id) => tasks.delete(id));
  handle(IPC.tasksRestore, idSchema, (id) => tasks.restore(id));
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
}
