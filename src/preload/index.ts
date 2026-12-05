import { contextBridge, ipcRenderer } from 'electron';
import { IPC, type AscendApi, type IpcChannel } from '../shared/ipc';

const invoke = (channel: IpcChannel, payload?: unknown) => ipcRenderer.invoke(channel, payload);

// Only these named operations cross the bridge. ipcRenderer itself is never exposed.
const api: AscendApi = {
  platform: process.platform,
  settings: {
    get: () => invoke(IPC.settingsGet),
    update: (patch) => invoke(IPC.settingsUpdate, patch),
    reset: () => invoke(IPC.settingsReset),
  },
  app: {
    getInfo: () => invoke(IPC.appGetInfo),
  },
};

contextBridge.exposeInMainWorld('ascend', api);
