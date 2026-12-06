import type {
  ActivityAction,
  CategoryColor,
  Priority,
  Recurrence,
  TaskStatus,
} from '../../../../shared/tasks';

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const PRIORITY_TONES = {
  low: 'neutral',
  medium: 'accent',
  high: 'warning',
  critical: 'danger',
} as const;

export const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Pending',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const ACTION_LABELS: Record<ActivityAction, string> = {
  created: 'Created',
  updated: 'Edited',
  completed: 'Completed',
  reopened: 'Moved to pending',
  started: 'Started',
  cancelled: 'Cancelled',
  deleted: 'Deleted',
  restored: 'Restored',
};

export const COLOR_VALUES: Record<CategoryColor, string> = {
  violet: '#8b7cf6',
  blue: '#4f9cf0',
  teal: '#2fb5ad',
  green: '#4fbd74',
  amber: '#dca03c',
  rose: '#e76f8e',
  slate: '#8a93a8',
};

export function describeRecurrence({ frequency, interval }: Recurrence): string {
  const unit = { daily: 'day', weekly: 'week', monthly: 'month' }[frequency];
  return interval === 1 ? `Every ${unit}` : `Every ${interval} ${unit}s`;
}

export const formatTimestamp = (timestamp: string) =>
  new Date(timestamp).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
