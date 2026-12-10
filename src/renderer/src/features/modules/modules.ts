import type { PageId } from '../../navigation';

export type ModulePageId = Exclude<
  PageId,
  | 'overview'
  | 'tasks'
  | 'analytics'
  | 'calendar'
  | 'projects'
  | 'habits'
  | 'reminders'
  | 'settings'
  | 'about'
>;

export interface ModulePlan {
  phase: number;
  capabilities: { title: string; detail: string }[];
}

export const MODULE_PLANS: Record<ModulePageId, ModulePlan> = {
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
