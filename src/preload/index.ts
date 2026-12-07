import { contextBridge, ipcRenderer } from 'electron';
import { EVENTS, IPC, NAVIGATION_TARGETS, type AscendApi, type IpcChannel } from '../shared/ipc';

const invoke = (channel: IpcChannel, payload?: unknown) => ipcRenderer.invoke(channel, payload);

/** Listens for a push message. The Electron event object is never handed to the page. */
function subscribe(channel: string, listener: (payload: unknown) => void): () => void {
  const wrapped = (_event: unknown, payload: unknown) => listener(payload);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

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
    onNavigate: (listener) =>
      subscribe(EVENTS.navigate, (target) => {
        const known = NAVIGATION_TARGETS.find((candidate) => candidate === target);
        if (known) listener(known);
      }),
  },
  reminders: {
    snapshot: () => invoke(IPC.remindersSnapshot),
    snooze: (id, minutes) => invoke(IPC.remindersSnooze, { id, minutes }),
    dismiss: (id) => invoke(IPC.remindersDismiss, id),
    dismissAll: () => invoke(IPC.remindersDismissAll),
    onChanged: (listener) => subscribe(EVENTS.remindersChanged, () => listener()),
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
