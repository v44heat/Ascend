import { AnalyticsPage } from '../../features/analytics/AnalyticsPage';
import { CalendarPage } from '../../features/calendar/CalendarPage';
import { AboutPage } from '../../features/about/AboutPage';
import { ModulePage } from '../../features/modules/ModulePage';
import { HabitsPage } from '../../features/habits/HabitsPage';
import { OverviewPage } from '../../features/overview/OverviewPage';
import { ProjectsPage } from '../../features/projects/ProjectsPage';
import { RemindersPage } from '../../features/reminders/RemindersPage';
import { SettingsPage } from '../../features/settings/SettingsPage';
import { TasksPage } from '../../features/tasks/TasksPage';
import type { PageId } from '../../navigation';

export function PageContent({ page }: { page: PageId }) {
  switch (page) {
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
      return <AnalyticsPage />;
    case 'reminders':
      return <RemindersPage />;
    case 'settings':
      return <SettingsPage />;
    case 'about':
      return <AboutPage />;
    default:
      return <ModulePage id={page} />;
  }
}
