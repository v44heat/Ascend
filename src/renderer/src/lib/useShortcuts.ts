import { useEffect } from 'react';
import { PAGES } from '../navigation';
import { useNavigation } from '../stores/navigation';
import { useOverlays } from '../stores/overlays';
import { useSettings } from '../stores/settings';
import { useTaskView } from '../stores/taskView';

export function useShortcuts() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.repeat) return;
      const key = event.key.toLowerCase();
      const modal = document.querySelector('[aria-modal="true"]');
      if (key === 'k') {
        event.preventDefault();
        // Search closes itself, but never stacks on top of another dialog.
        if (!modal || modal.getAttribute('aria-label') === 'Search ASCEND')
          useOverlays.getState().toggleSearch();
        return;
      }
      // Leave the page alone while a modal dialog is open.
      if (modal) return;
      if (key === '/') {
        useOverlays.getState().setHelping(true);
        event.preventDefault();
        return;
      }

      const primary = PAGES.filter((page) => page.group === 'primary')[Number(key) - 1];
      if (primary) {
        useNavigation.getState().navigate(primary.id);
      } else if (key === 'n') {
        useTaskView.getState().openEditor(null);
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
  }, []);
}
