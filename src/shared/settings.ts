import { z } from 'zod';
import { MAX_OFFSET_MINUTES, MAX_REMINDERS_PER_TASK } from './reminders';
import { prioritySchema } from './tasks';

export const themePreferenceSchema = z.enum(['dark', 'light', 'system']);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;

export const settingsSchema = z.strictObject({
  theme: themePreferenceSchema,
  sidebarCollapsed: z.boolean(),
  defaultPriority: prioritySchema,
  taskView: z.enum(['list', 'board']),
  /** Whether reminder notifications play the Windows notification sound. */
  notificationSound: z.boolean(),
  /** Offsets, in minutes before the deadline, added to a new task that has a due date. */
  defaultReminders: z.array(z.int().min(0).max(MAX_OFFSET_MINUTES)).max(MAX_REMINDERS_PER_TASK),
  /** What closing the window does: keep running in the system tray, quit, or ask. */
  backgroundMode: z.enum(['ask', 'tray', 'quit']),
  launchAtLogin: z.boolean(),
});
export type Settings = z.infer<typeof settingsSchema>;

/** A partial update. Unknown keys are rejected and at least one key is required. */
export const settingsPatchSchema = settingsSchema
  .partial()
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), {
    message: 'A settings update must change at least one value.',
  });
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  theme: 'dark',
  sidebarCollapsed: false,
  defaultPriority: 'medium',
  taskView: 'list',
  notificationSound: true,
  defaultReminders: [0],
  backgroundMode: 'ask',
  launchAtLogin: false,
});
