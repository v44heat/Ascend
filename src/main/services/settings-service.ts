import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  DEFAULT_SETTINGS,
  settingsSchema,
  type Settings,
  type SettingsPatch,
} from '../../shared/settings';

/**
 * Persists preferences as JSON in the user data directory.
 * Phase 2 moves this storage into the SQLite `settings` table behind the same methods.
 */
export class SettingsService {
  private current: Settings;

  constructor(private readonly filePath: string) {
    this.current = this.load();
  }

  get(): Settings {
    return { ...this.current };
  }

  update(patch: SettingsPatch): Settings {
    return this.save(settingsSchema.parse({ ...this.current, ...patch }));
  }

  reset(): Settings {
    return this.save({ ...DEFAULT_SETTINGS });
  }

  private load(): Settings {
    if (!existsSync(this.filePath)) return { ...DEFAULT_SETTINGS };
    try {
      const stored: unknown = JSON.parse(readFileSync(this.filePath, 'utf8'));
      // Fill in keys added by newer versions, keeping every value the user already chose.
      return settingsSchema.parse({ ...DEFAULT_SETTINGS, ...(stored as object) });
    } catch (error) {
      console.error('Settings file is unreadable. Keeping a copy and using defaults.', error);
      renameSync(this.filePath, `${this.filePath}.corrupt-${Date.now()}`);
      return { ...DEFAULT_SETTINGS };
    }
  }

  /** Writes to a temporary file first so an interrupted write cannot truncate the original. */
  private save(next: Settings): Settings {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.tmp`;
    writeFileSync(temporary, JSON.stringify(next, null, 2), 'utf8');
    renameSync(temporary, this.filePath);
    this.current = next;
    return this.get();
  }
}
