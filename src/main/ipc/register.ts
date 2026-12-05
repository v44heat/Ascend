import { app, ipcMain } from 'electron';
import { z } from 'zod';
import { IPC, type AppInfo, type IpcChannel } from '../../shared/ipc';
import { settingsPatchSchema, type Settings } from '../../shared/settings';
import type { SettingsService } from '../services/settings-service';
import { isTrustedUrl } from '../trusted-origin';
import { createHandler } from './create-handler';

interface Dependencies {
  settings: SettingsService;
  devServerUrl: string | undefined;
  onSettingsChanged: (settings: Settings) => void;
}

export function registerIpcHandlers({ settings, devServerUrl, onSettingsChanged }: Dependencies) {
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
    isPackaged: app.isPackaged,
  }));
}
