import { z } from 'zod';

export const themePreferenceSchema = z.enum(['dark', 'light', 'system']);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;

export const settingsSchema = z.strictObject({
  theme: themePreferenceSchema,
  sidebarCollapsed: z.boolean(),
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
});
