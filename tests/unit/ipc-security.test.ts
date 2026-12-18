import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { BackupService } from '../../src/main/backup/backup-service';
import { MIGRATIONS } from '../../src/main/db/migrations';
import { openDatabase, type Db } from '../../src/main/db/database';
import { CategoryRepository } from '../../src/main/repositories/category-repository';
import { SettingsRepository } from '../../src/main/repositories/settings-repository';
import { AnalyticsService } from '../../src/main/services/analytics-service';
import { CategoryService } from '../../src/main/services/category-service';
import { HabitService } from '../../src/main/services/habit-service';
import { ProjectService } from '../../src/main/services/project-service';
import { ReminderService } from '../../src/main/services/reminder-service';
import { BlockService } from '../../src/main/services/block-service';
import { SearchService } from '../../src/main/services/search-service';
import { SettingsService } from '../../src/main/services/settings-service';
import { TaskService } from '../../src/main/services/task-service';
import { UpdateService } from '../../src/main/updater';
import { IPC } from '../../src/shared/ipc';

type Listener = (event: { senderFrame: { url: string } }, payload: unknown) => Promise<unknown>;
const listeners = new Map<string, Listener>();

vi.mock('electron', () => ({
  app: {
    getName: () => 'ASCEND',
    getVersion: () => '0.9.0',
    getPath: () => '/tmp',
    isPackaged: false,
  },
  ipcMain: { handle: (channel: string, listener: Listener) => listeners.set(channel, listener) },
}));
const { registerIpcHandlers } = await import('../../src/main/ipc/register');

const TRUSTED = 'app://ascend/index.html';
let dir: string;
let db: Db;
const effects = {
  restart: vi.fn(),
  showFolder: vi.fn(),
  chooseBackupFile: vi.fn<() => Promise<string | null>>(async () => null),
  chooseSavePath: vi.fn(async () => null),
  openWeb: vi.fn(async () => {}),
  showFile: vi.fn(),
  chooseFile: vi.fn(async () => null),
  onSettingsChanged: vi.fn(),
  onRemindersAffected: vi.fn(),
  updateCheck: vi.fn(async () => ({ version: '9.9.9' })),
  updateDownload: vi.fn(async () => {}),
  updateInstall: vi.fn(),
  backedUp: vi.fn(),
};

const call = (channel: string, payload: unknown, url = TRUSTED) => {
  const listener = listeners.get(channel);
  if (!listener) throw new Error(`No handler for ${channel}`);
  return listener({ senderFrame: { url } }, payload) as Promise<{
    ok: boolean;
    data?: unknown;
    error?: { code: string; message: string };
  }>;
};

beforeEach(() => {
  listeners.clear();
  vi.clearAllMocks();
  dir = mkdtempSync(join(tmpdir(), 'ascend-ipc-'));
  db = openDatabase(join(dir, 'ascend.db'));
  registerIpcHandlers({
    blocks: new BlockService(db),
    search: new SearchService(db),
    updates: new UpdateService({
      currentVersion: '1.0.0',
      unavailableReason: null,
      createDriver: async () => ({
        check: effects.updateCheck,
        download: effects.updateDownload,
        install: effects.updateInstall,
      }),
      onChange: () => {},
      beforeInstall: effects.backedUp,
    }),
    backup: new BackupService({
      db,
      userDataDir: dir,
      schemaVersion: MIGRATIONS.length,
      appVersion: '0.9.0',
    }),
    backupActions: {
      chooseBackupFile: effects.chooseBackupFile,
      chooseSavePath: effects.chooseSavePath,
      showFolder: effects.showFolder,
      restart: effects.restart,
    },
    desktopStatus: () => ({
      quickAddShortcut: 'Ctrl+Alt+A',
      quickAddShortcutBlocked: false,
      trayActive: false,
      launchAtLoginAvailable: false,
      launchAtLoginEnabled: false,
    }),
    settings: new SettingsService(new SettingsRepository(db)),
    projects: new ProjectService(db),
    habits: new HabitService(db),
    analytics: new AnalyticsService(db),
    links: {
      openWeb: effects.openWeb,
      showFile: effects.showFile,
      chooseFile: effects.chooseFile,
    },
    tasks: new TaskService(db),
    categories: new CategoryService(new CategoryRepository(db)),
    reminders: new ReminderService(db),
    databasePath: join(dir, 'ascend.db'),
    devServerUrl: undefined,
    onSettingsChanged: effects.onSettingsChanged,
    onRemindersAffected: effects.onRemindersAffected,
  });
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const CHANNELS = Object.values(IPC) as string[];

/** Payloads a compromised page might send instead of what the interface would. */
const HOSTILE: [string, unknown][] = [
  ['an empty object', {}],
  ['a string', 'not-an-id'],
  ['a number', 12345],
  ['null', null],
  ['an array', [1, 2, 3]],
  ['a polluted object', JSON.parse('{"__proto__":{"polluted":true},"id":"x"}')],
  ['a path traversal', '../../../../etc/passwd'],
  ['a Windows path', 'C:\\Windows\\System32\\config\\SAM'],
  ['a huge string', 'x'.repeat(200_000)],
  ['a nested bomb', { id: { id: { id: { id: 'x' } } }, input: [[[[]]]] }],
];

describe('IPC surface', () => {
  it('registers a handler for every channel and nothing else', () => {
    expect([...listeners.keys()].sort()).toEqual([...CHANNELS].sort());
  });

  it('has unique channel names', () => {
    expect(new Set(CHANNELS).size).toBe(CHANNELS.length);
  });
});

describe('update channels', () => {
  const UPDATE_CHANNELS = [
    IPC.updatesStatus,
    IPC.updatesCheck,
    IPC.updatesDownload,
    IPC.updatesInstall,
  ];

  it.each(UPDATE_CHANNELS)('%s accepts no input from the page', async (channel) => {
    for (const [, payload] of HOSTILE) {
      expect(await call(channel, payload), channel).toMatchObject({
        ok: false,
        error: { code: 'INVALID_REQUEST' },
      });
    }
    expect(effects.updateCheck).not.toHaveBeenCalled();
    expect(effects.updateDownload).not.toHaveBeenCalled();
    expect(effects.updateInstall).not.toHaveBeenCalled();
  });

  it('refuses a download or an install that was not preceded by the earlier step', async () => {
    expect(await call(IPC.updatesDownload, undefined)).toMatchObject({
      ok: false,
      error: { code: 'CONFLICT' },
    });
    expect(await call(IPC.updatesInstall, undefined)).toMatchObject({
      ok: false,
      error: { code: 'CONFLICT' },
    });
    expect(effects.updateDownload).not.toHaveBeenCalled();
    expect(effects.updateInstall).not.toHaveBeenCalled();
    expect(effects.backedUp).not.toHaveBeenCalled();
  });

  it('walks check, download, install in order, backing up before the install', async () => {
    expect(await call(IPC.updatesStatus, undefined)).toMatchObject({
      ok: true,
      data: { status: 'idle', currentVersion: '1.0.0' },
    });
    expect(await call(IPC.updatesCheck, undefined)).toMatchObject({
      ok: true,
      data: { status: 'available', version: '9.9.9' },
    });
    expect(effects.updateDownload).not.toHaveBeenCalled();
    expect(await call(IPC.updatesDownload, undefined)).toMatchObject({
      ok: true,
      data: { status: 'ready' },
    });
    expect(effects.updateInstall).not.toHaveBeenCalled();
    expect(await call(IPC.updatesInstall, undefined)).toEqual({ ok: true, data: null });
    expect(effects.backedUp.mock.invocationCallOrder[0]).toBeLessThan(
      effects.updateInstall.mock.invocationCallOrder[0]!,
    );
  });

  it('never puts an address, a path or a raw error in what the page receives', async () => {
    effects.updateCheck.mockRejectedValueOnce(
      new Error('connect ECONNREFUSED 140.82.112.3:443 at C:\\Users\\me\\app'),
    );
    const result = await call(IPC.updatesCheck, undefined);
    const text = JSON.stringify(result);
    expect(text).not.toMatch(/140\.82|C:\\|ECONNREFUSED|at /);
  });
});

describe('untrusted senders', () => {
  const untrusted = [
    'https://evil.example/',
    'file:///C:/Users/me/page.html',
    'app://other/index.html',
    'http://127.0.0.1:5173/',
    'javascript:alert(1)',
    '',
  ];

  it.each(untrusted)('refuses every channel for %j and does nothing', async (url) => {
    for (const channel of CHANNELS) {
      const result = await call(channel, undefined, url);
      expect(result, channel).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    }
    expect(effects.restart).not.toHaveBeenCalled();
    expect(effects.openWeb).not.toHaveBeenCalled();
    expect(effects.showFile).not.toHaveBeenCalled();
    expect(effects.showFolder).not.toHaveBeenCalled();
    expect(effects.chooseFile).not.toHaveBeenCalled();
    expect(effects.chooseBackupFile).not.toHaveBeenCalled();
    expect(effects.onSettingsChanged).not.toHaveBeenCalled();
  });
});

describe('hostile input from a trusted page', () => {
  const READ_ONLY = [
    IPC.settingsGet,
    IPC.tasksList,
    IPC.activitySummary,
    IPC.remindersSnapshot,
    IPC.projectsSnapshot,
    IPC.habitsSnapshot,
    IPC.blocksList,
    IPC.backupList,
    IPC.backupCheckIntegrity,
    IPC.backupInfo,
    IPC.appGetInfo,
    IPC.desktopStatus,
    IPC.updatesStatus,
  ];

  it('never throws and never reports an internal error, whatever is sent', async () => {
    for (const channel of CHANNELS) {
      // Parameterless actions (a backup, a file dialog) would run for real, so they get no payload.
      if (channel === IPC.backupCreate || channel === IPC.settingsReset) continue;
      for (const [label, payload] of HOSTILE) {
        const result = await call(channel, payload);
        expect(result.error?.code, `${channel} failed internally on ${label}`).not.toBe('INTERNAL');
      }
    }
  });

  it('refuses a number, null or an array on every channel that takes input', async () => {
    const wrongShapes = [12345, null, [1, 2, 3]];
    for (const channel of CHANNELS) {
      if (READ_ONLY.includes(channel as never)) continue;
      if (channel === IPC.backupCreate || channel === IPC.settingsReset) continue;
      for (const payload of wrongShapes) {
        const result = await call(channel, payload);
        expect(result.ok, `${channel} accepted ${JSON.stringify(payload)}`).toBe(false);
      }
    }
  });

  it('refuses any payload on channels that take none', async () => {
    for (const channel of READ_ONLY) {
      for (const [label, payload] of HOSTILE) {
        const result = await call(channel, payload);
        expect(result, `${channel} accepted ${label}`).toMatchObject({
          ok: false,
          error: { code: 'INVALID_REQUEST' },
        });
      }
    }
    for (const channel of [IPC.backupCreate, IPC.settingsReset, IPC.backupOpenFolder]) {
      expect((await call(channel, { path: '/etc' })).error?.code).toBe('INVALID_REQUEST');
    }
    expect(effects.showFolder).not.toHaveBeenCalled();
  });

  it('rejects unknown keys in a settings change', async () => {
    const result = await call(IPC.settingsUpdate, { theme: 'dark', isAdmin: true });
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_REQUEST' } });
    expect(effects.onSettingsChanged).not.toHaveBeenCalled();
  });

  it('refuses long or one-character searches without querying', async () => {
    expect((await call(IPC.searchQuery, 'a')).ok).toBe(false);
    expect((await call(IPC.searchQuery, 'a'.repeat(101))).ok).toBe(false);
    expect((await call(IPC.searchQuery, "'; DROP TABLE tasks; --")).ok).toBe(true);
    expect((await call(IPC.tasksList, undefined)).ok).toBe(true);
  });
});

describe('planned time channels', () => {
  it('refuses malformed blocks and accepts a valid one for a real task', async () => {
    const created = await call(IPC.tasksCreate, {
      title: 'Plan me',
      description: '',
      categoryId: null,
      projectId: null,
      priority: 'medium',
      status: 'pending',
      startDate: null,
      dueDate: null,
      dueTime: null,
      recurrence: null,
      subtasks: [],
    });
    expect(created.ok).toBe(true);
    const taskId = (created as unknown as { data: { id: string } }).data.id;
    const day = '2999-01-01';
    for (const bad of [
      { taskId, date: day, start: '23:30', minutes: 60 },
      { taskId, date: day, start: '09:00', minutes: 5 },
      { taskId, date: 'tomorrow', start: '09:00', minutes: 60 },
      { taskId, date: day, start: '09:00', minutes: 60, admin: true },
      { taskId: '../../x', date: day, start: '09:00', minutes: 60 },
    ]) {
      expect((await call(IPC.blocksSet, bad)).ok).toBe(false);
    }
    expect((await call(IPC.blocksSet, { taskId, date: day, start: '09:00', minutes: 60 })).ok).toBe(
      true,
    );
    expect((await call(IPC.blocksClear, 'not-an-id')).ok).toBe(false);
    expect((await call(IPC.blocksClear, taskId)).ok).toBe(true);
  });
});

describe('file access through backup channels', () => {
  const outside = () => {
    const folder = mkdtempSync(join(tmpdir(), 'ascend-outside-'));
    const file = join(folder, 'secret.db');
    writeFileSync(file, 'not really a database');
    return { folder, file };
  };

  it('will not inspect, restore or delete a file the person did not choose', async () => {
    const { folder, file } = outside();
    try {
      for (const channel of [IPC.backupInspect, IPC.backupRestore, IPC.backupDelete]) {
        const result = await call(channel, file);
        expect(result.ok, channel).toBe(false);
      }
      expect(existsSync(file)).toBe(true);
      expect(effects.restart).not.toHaveBeenCalled();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('will not walk out of the backup folder with ..', async () => {
    const { folder, file } = outside();
    try {
      mkdirSync(join(dir, 'backups'), { recursive: true });
      const sneaky = join(dir, 'backups', '..', '..', file.slice(tmpdir().length + 1));
      for (const channel of [IPC.backupInspect, IPC.backupRestore, IPC.backupDelete]) {
        expect((await call(channel, sneaky)).ok, channel).toBe(false);
      }
      expect(existsSync(file)).toBe(true);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('does not unlock a chosen file that is not a valid backup', async () => {
    const { folder, file } = outside();
    try {
      effects.chooseBackupFile.mockResolvedValueOnce(file);
      const chosen = await call(IPC.backupChoose, undefined);
      expect(chosen).toMatchObject({ ok: true, data: { valid: false } });
      expect((await call(IPC.backupRestore, file)).ok).toBe(false);
      expect(effects.restart).not.toHaveBeenCalled();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe('links', () => {
  it('opens nothing for an id that is not a saved link', async () => {
    const result = await call(IPC.linksOpen, '00000000-0000-4000-8000-000000000000');
    expect(result.ok).toBe(false);
    expect(effects.openWeb).not.toHaveBeenCalled();
    expect(effects.showFile).not.toHaveBeenCalled();
  });
});

describe('error messages', () => {
  it('give the schema problem, not a stack trace or a file path', async () => {
    const result = await call(IPC.tasksCreate, { title: 5 });
    expect(result.ok).toBe(false);
    expect(result.error?.message).not.toMatch(/\bat .*\.(ts|js):\d+/);
    expect(result.error?.message).not.toContain(dir);
    expect(z.string().safeParse(result.error?.message).success).toBe(true);
  });
});
