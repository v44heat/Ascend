import { useEffect } from 'react';
import { PAGES } from '../navigation';
import { useNavigation } from '../stores/navigation';
import { useSettings } from '../stores/settings';

export function useShortcuts(toggleSearch: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.repeat) return;
      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        toggleSearch();
        return;
      }
      // Leave the page alone while a modal dialog is open.
      if (document.querySelector('[aria-modal="true"]')) return;

      const primary = PAGES.filter((page) => page.group === 'primary')[Number(key) - 1];
      if (primary) {
        useNavigation.getState().navigate(primary.id);
      } else if (key === ',') {
        useNavigation.getState().navigate('settings');
      } else if (key === 'b') {
        const { settings, update } = useSettings.getState();
        void update({ sidebarCollapsed: !settings.sidebarCollapsed });
      } else {
        return;
      }
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleSearch]);
}
