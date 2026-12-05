import { AboutPage } from '../../features/about/AboutPage';
import { ModulePage } from '../../features/modules/ModulePage';
import { OverviewPage } from '../../features/overview/OverviewPage';
import { SettingsPage } from '../../features/settings/SettingsPage';
import type { PageId } from '../../navigation';

export function PageContent({ page }: { page: PageId }) {
  switch (page) {
    case 'overview':
      return <OverviewPage />;
    case 'settings':
      return <SettingsPage />;
    case 'about':
      return <AboutPage />;
    default:
      return <ModulePage id={page} />;
  }
}
