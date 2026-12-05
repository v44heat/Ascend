import type { Settings, SettingsPatch } from './settings';

/** The complete list of IPC channels. Nothing outside this list is reachable from the renderer. */
export const IPC = {
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  settingsReset: 'settings:reset',
  appGetInfo: 'app:get-info',
} as const;

export type IpcChannel = (typeof IPC)[keyof typeof IPC];

export type IpcErrorCode = 'INVALID_REQUEST' | 'FORBIDDEN' | 'INTERNAL';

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
  };
}

export const TITLE_BAR_HEIGHT = 36;
