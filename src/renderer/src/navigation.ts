import {
  BellRing,
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  DatabaseBackup,
  Info,
  LayoutDashboard,
  ListChecks,
  Repeat,
  Settings,
  Sun,
  Target,
  type LucideIcon,
} from 'lucide-react';

export type PageId =
  | 'today'
  | 'overview'
  | 'tasks'
  | 'calendar'
  | 'projects'
  | 'habits'
  | 'reminders'
  | 'analytics'
  | 'review'
  | 'settings'
  | 'backup'
  | 'about';

export interface PageDefinition {
  id: PageId;
  label: string;
  icon: LucideIcon;
  group: 'primary' | 'secondary';
  summary: string;
}

export const PAGES: readonly PageDefinition[] = [
  {
    id: 'today',
    label: 'Today',
    icon: Sun,
    group: 'primary',
    summary: 'What to do now, in a suggested order.',
  },
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboard,
    group: 'primary',
    summary: 'Your day at a glance.',
  },
  {
    id: 'tasks',
    label: 'My Tasks',
    icon: ListChecks,
    group: 'primary',
    summary: 'Capture, prioritise and finish your work.',
  },
  {
    id: 'calendar',
    label: 'Calendar',
    icon: CalendarDays,
    group: 'primary',
    summary: 'Deadlines, milestones and habits by date.',
  },
  {
    id: 'projects',
    label: 'Goals & Projects',
    icon: Target,
    group: 'primary',
    summary: 'Break large objectives into milestones you can walk through.',
  },
  {
    id: 'habits',
    label: 'My Habits',
    icon: Repeat,
    group: 'primary',
    summary: 'Routines, check-ins and streaks.',
  },
  {
    id: 'reminders',
    label: 'Reminders',
    icon: BellRing,
    group: 'primary',
    summary: 'Windows notifications for what matters.',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: ChartColumn,
    group: 'primary',
    summary: 'How your work trends over time.',
  },
  {
    id: 'review',
    label: 'Weekly Review',
    icon: CalendarCheck,
    group: 'primary',
    summary: 'What slipped this week, and where to move it.',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    group: 'secondary',
    summary: 'Make ASCEND behave the way you work.',
  },
  {
    id: 'backup',
    label: 'Backup & Restore',
    icon: DatabaseBackup,
    group: 'secondary',
    summary: 'Protect your data and recover it safely.',
  },
  {
    id: 'about',
    label: 'About ASCEND',
    icon: Info,
    group: 'secondary',
    summary: 'Version and system details.',
  },
];

export function getPage(id: PageId): PageDefinition {
  const page = PAGES.find((candidate) => candidate.id === id);
  if (!page) throw new Error(`Unknown page: ${id}`);
  return page;
}
