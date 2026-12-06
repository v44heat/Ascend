import { existsSync, readFileSync, renameSync } from 'node:fs';
import {
  DEFAULT_SETTINGS,
  settingsSchema,
  type Settings,
  type SettingsPatch,
} from '../../shared/settings';
import type { SettingsRepository } from '../repositories/settings-repository';

export class SettingsService {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  get(): Settings {
    const stored = this.repository.readAll();
    const result: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    // Each value is checked on its own, so one bad entry cannot discard the others.
    for (const [key, schema] of Object.entries(settingsSchema.shape)) {
      const parsed = schema.safeParse(stored[key]);
      if (parsed.success) result[key] = parsed.data;
    }
    return settingsSchema.parse(result);
  }

  update(patch: SettingsPatch): Settings {
    return this.save(settingsSchema.parse({ ...this.get(), ...patch }));
  }

  reset(): Settings {
    return this.save({ ...DEFAULT_SETTINGS });
  }

  /** Moves preferences saved by Phase 1 into the database, once. The old file is kept, renamed. */
  importLegacyFile(filePath: string) {
    if (!existsSync(filePath) || !this.repository.isEmpty()) return;
    try {
      const stored = JSON.parse(readFileSync(filePath, 'utf8')) as object;
      this.save(settingsSchema.parse({ ...DEFAULT_SETTINGS, ...stored }));
      renameSync(filePath, `${filePath}.imported`);
    } catch (error) {
      console.error('Earlier settings could not be imported. Keeping a copy.', error);
      renameSync(filePath, `${filePath}.corrupt-${this.now().getTime()}`);
    }
  }

  private save(next: Settings): Settings {
    this.repository.writeAll(next, this.now().toISOString());
    return next;
  }
}
