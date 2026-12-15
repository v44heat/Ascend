import { z } from 'zod';
import { MAX_OFFSET_MINUTES, MAX_REMINDERS_PER_TASK } from './reminders';
import { prioritySchema } from './tasks';

export const themePreferenceSchema = z.enum(['dark', 'light', 'system']);

export const ACCENT_COLORS = ['indigo', 'teal', 'rose', 'amber', 'sky'] as const;
export const accentColorSchema = z.enum(ACCENT_COLORS);
export type AccentColor = z.infer<typeof accentColorSchema>;

/** Shortcuts offered for adding a task from any application. A fixed list keeps them valid. */
export const QUICK_ADD_SHORTCUTS = [
  'Ctrl+Alt+A',
  'Ctrl+Alt+N',
  'Ctrl+Shift+Space',
  'Ctrl+Alt+Space',
] as const;
export const quickAddShortcutSchema = z.enum(QUICK_ADD_SHORTCUTS);
export type QuickAddShortcut = z.infer<typeof quickAddShortcutSchema>;

export const timeFormatSchema = z.enum(['system', '12h', '24h']);
export const dateFormatSchema = z.enum(['system', 'dmy', 'mdy', 'iso']);
export type TimeFormat = z.infer<typeof timeFormatSchema>;
export type DateFormat = z.infer<typeof dateFormatSchema>;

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
  accentColor: accentColorSchema,
  timeFormat: timeFormatSchema,
  dateFormat: dateFormatSchema,
  /** Master switch for Windows notifications. Reminders are still recorded when it is off. */
  notificationsEnabled: z.boolean(),
  /** Whether a notification names the task. Off shows a generic message instead. */
  notificationDetails: z.boolean(),
  /** Minimising the window sends it to the tray instead of the taskbar. */
  minimizeToTray: z.boolean(),
  /** Reopen the window where it was, at the size it was. */
  rememberWindow: z.boolean(),
  alwaysOnTop: z.boolean(),
  /** A system-wide shortcut that opens ASCEND ready to add a task. */
  quickAddShortcutEnabled: z.boolean(),
  quickAddShortcut: quickAddShortcutSchema,
  /**
   * Look for a newer release on GitHub when ASCEND starts. Off by default: ASCEND makes no network
   * request unless this is on or the person presses "Check for updates".
   */
  checkForUpdates: z.boolean(),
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
  accentColor: 'indigo',
  timeFormat: 'system',
  dateFormat: 'system',
  notificationsEnabled: true,
  notificationDetails: true,
  minimizeToTray: false,
  rememberWindow: true,
  alwaysOnTop: false,
  quickAddShortcutEnabled: true,
  quickAddShortcut: 'Ctrl+Alt+A',
  checkForUpdates: false,
});
