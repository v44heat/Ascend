import type { PageId } from '../../navigation';

export type ModulePageId = Exclude<
  PageId,
  'overview' | 'tasks' | 'calendar' | 'projects' | 'habits' | 'reminders' | 'settings' | 'about'
>;

export interface ModulePlan {
  phase: number;
  capabilities: { title: string; detail: string }[];
}

export const MODULE_PLANS: Record<ModulePageId, ModulePlan> = {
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
