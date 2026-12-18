import { lazy, Suspense } from 'react';
import { CalendarPage } from '../../features/calendar/CalendarPage';
import { AboutPage } from '../../features/about/AboutPage';
import { HabitsPage } from '../../features/habits/HabitsPage';
import { OverviewPage } from '../../features/overview/OverviewPage';
import { ProjectsPage } from '../../features/projects/ProjectsPage';
import { ReviewPage } from '../../features/review/ReviewPage';
import { RemindersPage } from '../../features/reminders/RemindersPage';
import { SettingsPage } from '../../features/settings/SettingsPage';
import { TasksPage } from '../../features/tasks/TasksPage';
import { TodayPage } from '../../features/today/TodayPage';
import type { PageId } from '../../navigation';
import { Skeleton } from '../ui/Skeleton';

// Analytics brings the charting library, and Backup is rarely opened, so neither is in the
// first download. They load the first time their page is opened.
const AnalyticsPage = lazy(() =>
  import('../../features/analytics/AnalyticsPage').then((module) => ({
    default: module.AnalyticsPage,
  })),
);
const BackupPage = lazy(() =>
  import('../../features/backup/BackupPage').then((module) => ({ default: module.BackupPage })),
);

function Loading() {
  return (
    <div role="status" aria-label="Loading page" className="flex flex-col gap-3">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-40" />
      <Skeleton className="h-40" />
    </div>
  );
}

export function PageContent({ page }: { page: PageId }) {
  switch (page) {
    case 'today':
      return <TodayPage />;
    case 'review':
      return <ReviewPage />;
    case 'overview':
      return <OverviewPage />;
    case 'tasks':
      return <TasksPage />;
    case 'calendar':
      return <CalendarPage />;
    case 'habits':
      return <HabitsPage />;
    case 'projects':
      return <ProjectsPage />;
    case 'analytics':
      return (
        <Suspense fallback={<Loading />}>
          <AnalyticsPage />
        </Suspense>
      );
    case 'reminders':
      return <RemindersPage />;
    case 'settings':
      return <SettingsPage />;
    case 'about':
      return <AboutPage />;
    case 'backup':
      return (
        <Suspense fallback={<Loading />}>
          <BackupPage />
        </Suspense>
      );
  }
}
