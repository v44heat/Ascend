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
  tasks: {
    list: () => invoke(IPC.tasksList),
    create: (input) => invoke(IPC.tasksCreate, input),
    update: (id, input) => invoke(IPC.tasksUpdate, { id, input }),
    setStatus: (id, status) => invoke(IPC.tasksSetStatus, { id, status }),
    delete: (id) => invoke(IPC.tasksDelete, id),
    restore: (id) => invoke(IPC.tasksRestore, id),
    toggleSubtask: (subtaskId, done) => invoke(IPC.tasksToggleSubtask, { subtaskId, done }),
    history: (id) => invoke(IPC.tasksHistory, id),
  },
  categories: {
    create: (input) => invoke(IPC.categoriesCreate, input),
    update: (id, input) => invoke(IPC.categoriesUpdate, { id, input }),
    delete: (id) => invoke(IPC.categoriesDelete, id),
  },
  activity: {
    summary: () => invoke(IPC.activitySummary),
  },
};

contextBridge.exposeInMainWorld('ascend', api);
