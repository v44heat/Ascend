import { contextBridge, ipcRenderer } from 'electron';
import { EVENTS, IPC, NAVIGATION_TARGETS, type AscendApi, type IpcChannel } from '../shared/ipc';
import type { UpdateState } from '../shared/updates';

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
  desktop: {
    status: () => invoke(IPC.desktopStatus),
  },
  blocks: {
    list: () => invoke(IPC.blocksList),
    set: (input) => invoke(IPC.blocksSet, input),
    clear: (taskId) => invoke(IPC.blocksClear, taskId),
  },
  updates: {
    status: () => invoke(IPC.updatesStatus),
    check: () => invoke(IPC.updatesCheck),
    download: () => invoke(IPC.updatesDownload),
    install: () => invoke(IPC.updatesInstall),
    onChanged: (listener) =>
      subscribe(EVENTS.updatesChanged, (state) => listener(state as UpdateState)),
  },
  search: {
    query: (text) => invoke(IPC.searchQuery, text),
  },
  backup: {
    list: () => invoke(IPC.backupList),
    create: () => invoke(IPC.backupCreate),
    saveCopy: () => invoke(IPC.backupSaveCopy),
    choose: () => invoke(IPC.backupChoose),
    inspect: (path) => invoke(IPC.backupInspect, path),
    delete: (path) => invoke(IPC.backupDelete, path),
    checkIntegrity: () => invoke(IPC.backupCheckIntegrity),
    info: () => invoke(IPC.backupInfo),
    exportInfo: () => invoke(IPC.backupExportInfo),
    restore: (path) => invoke(IPC.backupRestore, path),
    openFolder: () => invoke(IPC.backupOpenFolder),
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
  projects: {
    snapshot: () => invoke(IPC.projectsSnapshot),
    create: (input) => invoke(IPC.projectsCreate, input),
    update: (id, input) => invoke(IPC.projectsUpdate, { id, input }),
    setArchived: (id, archived) => invoke(IPC.projectsSetArchived, { id, archived }),
    delete: (id) => invoke(IPC.projectsDelete, id),
    history: (id) => invoke(IPC.projectsHistory, id),
  },
  goals: {
    create: (input) => invoke(IPC.goalsCreate, input),
    update: (id, input) => invoke(IPC.goalsUpdate, { id, input }),
    setArchived: (id, archived) => invoke(IPC.goalsSetArchived, { id, archived }),
    delete: (id) => invoke(IPC.goalsDelete, id),
  },
  milestones: {
    create: (projectId, input) => invoke(IPC.milestonesCreate, { projectId, input }),
    update: (id, input, override) => invoke(IPC.milestonesUpdate, { id, input, override }),
    setDone: (id, done, override) => invoke(IPC.milestonesSetDone, { id, done, override }),
    delete: (id) => invoke(IPC.milestonesDelete, id),
    reorder: (projectId, ids) => invoke(IPC.milestonesReorder, { projectId, ids }),
    toggleChecklistItem: (itemId, done) => invoke(IPC.checklistToggle, { itemId, done }),
  },
  templates: {
    saveProject: (projectId, name, description) =>
      invoke(IPC.templatesSave, { projectId, name, description }),
    update: (id, name, description) => invoke(IPC.templatesUpdate, { id, name, description }),
    duplicate: (id) => invoke(IPC.templatesDuplicate, id),
    delete: (id) => invoke(IPC.templatesDelete, id),
    createProject: (request) => invoke(IPC.templatesUse, request),
  },
  links: {
    open: (id) => invoke(IPC.linksOpen, id),
    chooseFile: () => invoke(IPC.linksChooseFile),
  },
  analytics: {
    report: (range) => invoke(IPC.analyticsReport, range),
  },
  habits: {
    snapshot: () => invoke(IPC.habitsSnapshot),
    create: (input) => invoke(IPC.habitsCreate, input),
    update: (id, input) => invoke(IPC.habitsUpdate, { id, input }),
    setArchived: (id, archived) => invoke(IPC.habitsSetArchived, { id, archived }),
    delete: (id) => invoke(IPC.habitsDelete, id),
    checkIn: (input) => invoke(IPC.habitsCheckIn, input),
    clearCheckIn: (habitId, date) => invoke(IPC.habitsClearCheckIn, { habitId, date }),
  },
};

contextBridge.exposeInMainWorld('ascend', api);
