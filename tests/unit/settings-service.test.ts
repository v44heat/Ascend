import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsService } from '../../src/main/services/settings-service';
import { DEFAULT_SETTINGS, settingsPatchSchema } from '../../src/shared/settings';

let directory: string;
let file: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'ascend-settings-'));
  file = join(directory, 'settings.json');
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe('SettingsService', () => {
  it('starts with defaults when nothing is stored', () => {
    expect(new SettingsService(file).get()).toEqual(DEFAULT_SETTINGS);
  });

  it('persists changes across instances, as after an application restart', () => {
    new SettingsService(file).update({ theme: 'light' });
    new SettingsService(file).update({ sidebarCollapsed: true });
    expect(new SettingsService(file).get()).toEqual({ theme: 'light', sidebarCollapsed: true });
  });

  it('fills in missing keys without discarding stored ones', () => {
    writeFileSync(file, JSON.stringify({ theme: 'system' }));
    expect(new SettingsService(file).get()).toEqual({ theme: 'system', sidebarCollapsed: false });
  });

  it.each(['{ not json', JSON.stringify({ theme: 'neon' })])(
    'preserves an unreadable file and falls back to defaults: %s',
    (content) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      writeFileSync(file, content);
      expect(new SettingsService(file).get()).toEqual(DEFAULT_SETTINGS);
      const copy = readdirSync(directory).find((name) => name.includes('.corrupt-'));
      expect(copy).toBeDefined();
      expect(readFileSync(join(directory, copy!), 'utf8')).toBe(content);
    },
  );

  it('reset restores and stores the defaults', () => {
    const service = new SettingsService(file);
    service.update({ theme: 'light' });
    service.reset();
    expect(new SettingsService(file).get()).toEqual(DEFAULT_SETTINGS);
  });

  it('does not let callers mutate its state', () => {
    const service = new SettingsService(file);
    service.get().theme = 'light';
    expect(service.get().theme).toBe('dark');
  });
});

describe('settingsPatchSchema', () => {
  it.each([{}, { theme: 'neon' }, { sidebarCollapsed: 'yes' }, { admin: true }, null, undefined])(
    'rejects %j',
    (patch) => expect(settingsPatchSchema.safeParse(patch).success).toBe(false),
  );

  it('accepts a single valid change', () => {
    expect(settingsPatchSchema.parse({ theme: 'light' })).toEqual({ theme: 'light' });
  });
});
