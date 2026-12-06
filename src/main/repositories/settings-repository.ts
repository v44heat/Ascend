import type { Db } from '../db/database';

export class SettingsRepository {
  constructor(private readonly db: Db) {}

  isEmpty(): boolean {
    return this.db.prepare('SELECT 1 FROM settings LIMIT 1').get() === undefined;
  }

  /** Stored values keyed by setting name. Values that are not valid JSON are skipped. */
  readAll(): Record<string, unknown> {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as {
      key: string;
      value: string;
    }[];
    const values: Record<string, unknown> = {};
    for (const { key, value } of rows) {
      try {
        values[key] = JSON.parse(value);
      } catch {
        console.error(`Ignoring an unreadable setting: ${key}`);
      }
    }
    return values;
  }

  writeAll(values: object, now: string) {
    const upsert = this.db.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
       WHERE settings.value <> excluded.value`,
    );
    this.db.transaction(() => {
      for (const [key, value] of Object.entries(values))
        upsert.run(key, JSON.stringify(value), now);
    })();
  }
}
