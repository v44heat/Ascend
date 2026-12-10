import { dateFromKey } from '../../../../shared/dates';

export const shortDate = (key: string) =>
  dateFromKey(key).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export const longDay = (key: string) =>
  dateFromKey(key).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** `2026-03` as "Mar 2026". */
export const monthLabel = (month: string) =>
  dateFromKey(`${month}-01`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

export const percent = (value: number | null) =>
  value === null ? 'No data' : `${Math.round(value)}%`;

/** A cell colour for a rate: faint at 0, full success colour at 100. */
export function heatColor(value: number | null): string {
  if (value === null) return 'transparent';
  const strength = Math.round(12 + (Math.max(0, Math.min(100, value)) / 100) * 78);
  return `color-mix(in srgb, var(--success) ${strength}%, var(--surface))`;
}
