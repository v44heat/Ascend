import { z } from 'zod';

/** A backup file kept in ASCEND's own backup folder. */
export interface BackupInfo {
  path: string;
  name: string;
  /** When the file was written, as an ISO timestamp. */
  createdAt: string;
  sizeBytes: number;
  /** Made by you, or automatically before a restore replaced your data. */
  kind: 'manual' | 'before-restore';
}

/** What was found when a backup file was opened and checked. Nothing is changed by checking. */
export interface BackupCheck {
  path: string;
  name: string;
  valid: boolean;
  /** Plain-language reasons the file cannot be restored. Empty when valid. */
  problems: string[];
  schemaVersion: number | null;
  sizeBytes: number;
  createdAt: string;
  /** Rows per table, so you can recognise the data before restoring it. */
  counts: Record<string, number>;
  /** True when the file comes from an older ASCEND and will be upgraded after restoring. */
  needsUpgrade: boolean;
}

export interface IntegrityReport {
  ok: boolean;
  problems: string[];
  checkedAt: string;
}

export interface DatabaseInfo {
  path: string;
  sizeBytes: number;
  schemaVersion: number;
  appVersion: string;
  backupFolder: string;
  counts: Record<string, number>;
  generatedAt: string;
}

/** The result of asking to save somewhere: null when the person cancelled the dialog. */
export type SavedFile = { path: string } | null;

export interface RestoreStarted {
  /** The copy of the current data made before anything was replaced. */
  safetyBackup: BackupInfo;
}

export const backupPathSchema = z.string().min(1).max(1024);
