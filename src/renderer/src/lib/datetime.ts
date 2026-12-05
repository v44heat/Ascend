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

export const formatLongDate = (date: Date) =>
  date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

export const formatShortDate = (date: Date) =>
  date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

export const formatTime = (date: Date) =>
  date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
