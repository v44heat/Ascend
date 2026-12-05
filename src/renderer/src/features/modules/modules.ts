import type { PageId } from '../../navigation';

export type ModulePageId = Exclude<PageId, 'overview' | 'settings' | 'about'>;

export interface ModulePlan {
  phase: number;
  capabilities: { title: string; detail: string }[];
}

export const MODULE_PLANS: Record<ModulePageId, ModulePlan> = {
  tasks: {
    phase: 2,
    capabilities: [
      {
        title: 'Priorities and statuses',
        detail: 'Low to critical, pending through completed or cancelled.',
      },
      { title: 'List and Kanban views', detail: 'The same tasks, arranged the way you prefer.' },
      {
        title: 'Subtasks, search and filters',
        detail: 'Narrow by status, priority, category and date.',
      },
      {
        title: 'Completion history',
        detail: 'Stored locally in SQLite, including reopened tasks.',
      },
    ],
  },
  calendar: {
    phase: 3,
    capabilities: [
      {
        title: 'Month, week and day views',
        detail: 'Move between periods and jump back to today.',
      },
      { title: 'Task deadlines', detail: 'Select an event to open the task behind it.' },
      {
        title: 'Distinct event types',
        detail: 'Deadlines and reminders first; milestones and habits join later.',
      },
    ],
  },
  reminders: {
    phase: 3,
    capabilities: [
      {
        title: 'Windows notifications',
        detail: 'Scheduled by the background process, not this window.',
      },
      {
        title: 'Several reminders per task',
        detail: 'A day before, an hour before, at the deadline or a custom time.',
      },
      {
        title: 'Snooze, dismiss and history',
        detail: 'Missed reminders are recovered at startup.',
      },
      {
        title: 'System tray',
        detail:
          'Reminders continue after the window closes. They cannot fire while the PC is off or asleep.',
      },
    ],
  },
  projects: {
    phase: 4,
    capabilities: [
      {
        title: 'Goal to checklist hierarchy',
        detail: 'Goals, projects, milestones and checklist items.',
      },
      {
        title: 'Milestone dependencies',
        detail: 'Order is enforced unless you explicitly override it.',
      },
      { title: 'Automatic progress', detail: 'By milestone count or by the weight you assign.' },
      { title: 'Templates', detail: 'Reuse the structure of a project that worked.' },
    ],
  },
  habits: {
    phase: 5,
    capabilities: [
      { title: 'Flexible schedules', detail: 'Daily, weekly or custom recurrence.' },
      { title: 'Check-ins and streaks', detail: 'Current and longest streak for each habit.' },
      {
        title: 'Habit calendar',
        detail: 'Missed days are recorded without being treated as failed tasks.',
      },
    ],
  },
  analytics: {
    phase: 6,
    capabilities: [
      { title: 'Completion trends', detail: 'Daily, weekly and monthly, over any date range.' },
      { title: 'Project comparison', detail: 'Progress side by side.' },
      { title: 'Habit consistency', detail: 'How closely you keep each schedule.' },
    ],
  },
  backup: {
    phase: 7,
    capabilities: [
      { title: 'Manual backups', detail: 'Timestamped and validated.' },
      {
        title: 'Safe restore',
        detail: 'Your current data is copied before anything is replaced.',
      },
      { title: 'Integrity checks', detail: 'Damage is detected before it spreads.' },
    ],
  },
};
