import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { SettingsRepository } from '../../src/main/repositories/settings-repository';
import { SettingsService } from '../../src/main/services/settings-service';
import { DEFAULT_SETTINGS, settingsPatchSchema } from '../../src/shared/settings';

let directory: string;
let db: Db;

const open = () => {
  db = openDatabase(join(directory, 'ascend.db'));
  return new SettingsService(new SettingsRepository(db));
};
const reopen = () => {
  db.close();
  return open();
};

beforeEach(() => (directory = mkdtempSync(join(tmpdir(), 'ascend-settings-'))));
afterEach(() => {
  db?.close();
  rmSync(directory, { recursive: true, force: true });
});

describe('SettingsService', () => {
  it('starts with defaults when nothing is stored', () => {
    expect(open().get()).toEqual(DEFAULT_SETTINGS);
  });

  it('persists changes across restarts', () => {
    open().update({ theme: 'light' });
    reopen().update({ taskView: 'board' });
    expect(reopen().get()).toEqual({ ...DEFAULT_SETTINGS, theme: 'light', taskView: 'board' });
  });

  it('replaces only an invalid value with its default', () => {
    const service = open();
    service.update({ theme: 'light', sidebarCollapsed: true });
    db.prepare("UPDATE settings SET value = '\"neon\"' WHERE key = 'theme'").run();
    expect(service.get()).toMatchObject({ theme: 'dark', sidebarCollapsed: true });
  });

  it('reset restores the defaults', () => {
    const service = open();
    service.update({ defaultPriority: 'critical' });
    service.reset();
    expect(reopen().get()).toEqual(DEFAULT_SETTINGS);
  });
});

describe('importing Phase 1 preferences', () => {
  const legacy = () => join(directory, 'settings.json');

  it('moves them into the database once and keeps the original', () => {
    writeFileSync(legacy(), JSON.stringify({ theme: 'light', sidebarCollapsed: true }));
    const service = open();
    service.importLegacyFile(legacy());
    expect(service.get()).toMatchObject({ theme: 'light', sidebarCollapsed: true });
    expect(existsSync(legacy())).toBe(false);
    expect(existsSync(`${legacy()}.imported`)).toBe(true);
  });

  it('never overwrites preferences already in the database', () => {
    const service = open();
    service.update({ theme: 'system' });
    writeFileSync(legacy(), JSON.stringify({ theme: 'light' }));
    service.importLegacyFile(legacy());
    expect(service.get().theme).toBe('system');
  });

  it('keeps a copy of an unreadable file', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    writeFileSync(legacy(), '{ not json');
    const service = open();
    service.importLegacyFile(legacy());
    expect(service.get()).toEqual(DEFAULT_SETTINGS);
    const copy = readdirSync(directory).find((name) => name.includes('.corrupt-'))!;
    expect(readFileSync(join(directory, copy), 'utf8')).toBe('{ not json');
  });
});

describe('update checks', () => {
  it('are off by default, so ASCEND makes no network request on its own', () => {
    expect(DEFAULT_SETTINGS.checkForUpdates).toBe(false);
    expect(open().get().checkForUpdates).toBe(false);
  });

  it('stay off for a database saved before the setting existed', () => {
    const service = open();
    service.update({ theme: 'light' });
    db.prepare("DELETE FROM settings WHERE key = 'checkForUpdates'").run();
    expect(reopen().get()).toMatchObject({ theme: 'light', checkForUpdates: false });
  });

  it('can be turned on and survive a restart', () => {
    open().update({ checkForUpdates: true });
    expect(reopen().get().checkForUpdates).toBe(true);
  });

  it('ignore a stored value that is not true or false', () => {
    open();
    db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run(
      'checkForUpdates',
      JSON.stringify('yes'),
      'x',
    );
    expect(reopen().get().checkForUpdates).toBe(false);
  });
});

describe('settingsPatchSchema', () => {
  it.each([{}, { theme: 'neon' }, { taskView: 'grid' }, { admin: true }, null, undefined])(
    'rejects %j',
    (patch) => expect(settingsPatchSchema.safeParse(patch).success).toBe(false),
  );

  it('accepts a single valid change', () => {
    expect(settingsPatchSchema.parse({ theme: 'light' })).toEqual({ theme: 'light' });
  });
});
