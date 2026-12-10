import type { DateFormat, TimeFormat } from '../../../shared/settings';

const MINUTES_PER_DAY = 24 * 60;

/** Share of the local day that has passed, from 0 to 1. */
export function dayProgress(date: Date): number {
  return (date.getHours() * 60 + date.getMinutes()) / MINUTES_PER_DAY;
}

export function timeLeftToday(date: Date): string {
  const left = MINUTES_PER_DAY - (date.getHours() * 60 + date.getMinutes());
  const hours = Math.floor(left / 60);
  const minutes = left % 60;
  if (hours === 0) return `${minutes} min left today`;
  return minutes === 0 ? `${hours} h left today` : `${hours} h ${minutes} min left today`;
}

export function greeting(date: Date): string {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** The person's choices. Set once from the settings, read by every formatter below. */
let display: { time: TimeFormat; date: DateFormat } = { time: 'system', date: 'system' };

export function setDisplayFormat(next: { time: TimeFormat; date: DateFormat }) {
  display = next;
}

const hour12 = () => (display.time === 'system' ? undefined : display.time === '12h');

const WEEKDAY = { weekday: 'short' } as const;
const part = (date: Date, options: Intl.DateTimeFormatOptions, locale = 'en-GB') =>
  date.toLocaleDateString(locale, options);

const isoDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function formatLongDate(date: Date): string {
  switch (display.date) {
    case 'dmy':
      return part(date, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
    case 'mdy':
      return part(date, { weekday: 'long', day: 'numeric', month: 'long' }, 'en-US');
    case 'iso':
      return `${isoDate(date)} ${part(date, { weekday: 'long' })}`;
    default:
      return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  }
}

export function formatShortDate(date: Date): string {
  switch (display.date) {
    case 'dmy':
      return part(date, { ...WEEKDAY, day: 'numeric', month: 'short' }).replace(',', '');
    case 'mdy':
      return part(date, { ...WEEKDAY, day: 'numeric', month: 'short' }, 'en-US');
    case 'iso':
      return isoDate(date);
    default:
      return date.toLocaleDateString(undefined, { ...WEEKDAY, day: 'numeric', month: 'short' });
  }
}

export const formatTime = (date: Date) =>
  date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: hour12() });

/** A date and time together, for records such as backups. */
export const formatDateTime = (date: Date) => `${formatShortDate(date)}, ${formatTime(date)}`;
