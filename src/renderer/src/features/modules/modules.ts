import type { PageId } from '../../navigation';

export type ModulePageId = Exclude<
  PageId,
  'overview' | 'tasks' | 'calendar' | 'reminders' | 'settings' | 'about'
>;

export interface ModulePlan {
  phase: number;
  capabilities: { title: string; detail: string }[];
}

export const MODULE_PLANS: Record<ModulePageId, ModulePlan> = {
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
