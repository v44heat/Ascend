import { useEffect, useRef } from 'react';
import { CommandPalette } from '../../features/search/CommandPalette';
import { PlanDialog } from '../../features/plan/PlanDialog';
import { ShortcutsDialog } from '../../features/search/ShortcutsDialog';
import { TaskEditor } from '../../features/tasks/TaskEditor';
import { useShortcuts } from '../../lib/useShortcuts';
import { useNavigation } from '../../stores/navigation';
import { useOverlays } from '../../stores/overlays';
import { PAGES } from '../../navigation';
import { useSettings } from '../../stores/settings';
import { useTaskView } from '../../stores/taskView';
import { useBlocks } from '../../stores/blocks';
import { useHabits } from '../../stores/habits';
import { useProjects } from '../../stores/projects';
import { useReminders } from '../../stores/reminders';
import { useTasks } from '../../stores/tasks';
import { useUpdates } from '../../stores/updates';
import { Header } from './Header';
import { PageContent } from './PageContent';
import { Sidebar } from './Sidebar';

export function AppShell() {
  const page = useNavigation((state) => state.page);
  const searching = useOverlays((state) => state.searching);
  const helping = useOverlays((state) => state.helping);
  useShortcuts();
  const firstPage = useRef(true);
  const pageLabel = PAGES.find((item) => item.id === page)?.label ?? '';
  // After a page change, move focus to the page so keyboard and screen reader users start there.
  useEffect(() => {
    if (firstPage.current) {
      firstPage.current = false;
      return;
    }
    if (!document.querySelector('[aria-modal="true"]'))
      document.getElementById('page-title')?.focus();
  }, [page]);
  const loadTasks = useTasks((state) => state.load);
  useEffect(() => void loadTasks(), [loadTasks]);
  const loadProjects = useProjects((state) => state.load);
  useEffect(() => void loadProjects(), [loadProjects]);
  const loadHabits = useHabits((state) => state.load);
  useEffect(() => void loadHabits(), [loadHabits]);
  const loadBlocks = useBlocks((state) => state.load);
  useEffect(() => void loadBlocks(), [loadBlocks]);
  const loadUpdates = useUpdates((state) => state.load);
  const applyUpdate = useUpdates((state) => state.apply);
  useEffect(() => {
    void loadUpdates();
    // A check that finishes in the background (automatic checks) reports here.
    return window.ascend.updates.onChanged(applyUpdate);
  }, [loadUpdates, applyUpdate]);
  const loadReminders = useReminders((state) => state.load);
  const navigate = useNavigation((state) => state.navigate);
  const openEditor = useTaskView((state) => state.openEditor);
  const formats = useSettings(
    (state) => `${state.settings.timeFormat}-${state.settings.dateFormat}`,
  );
  useEffect(() => {
    void loadReminders();
    // The background process reports reminders that fired, and notification clicks.
    const offChanged = window.ascend.reminders.onChanged(() => {
      void loadReminders();
      void loadTasks();
    });
    const offNavigate = window.ascend.app.onNavigate((target) => {
      if (target === 'reminders') navigate('reminders');
      // The system-wide shortcut opens ASCEND straight into a new task.
      if (target === 'new-task') openEditor(null);
    });
    return () => {
      offChanged();
      offNavigate();
    };
  }, [loadReminders, loadTasks, navigate, openEditor]);

  return (
    <div className="flex min-h-0 flex-1">
      <a
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('page-title')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-[13px] focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onSearch={() => useOverlays.getState().toggleSearch()} />
        {/* Keyed by page so each page starts at the top and fades in. */}
        <main
          id="main"
          key={`${page}-${formats}`}
          aria-label={pageLabel}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <div className="mx-auto w-full max-w-6xl p-6 page-enter">
            <PageContent page={page} />
          </div>
        </main>
      </div>
      <TaskEditor />
      <PlanDialog />
      {searching && <CommandPalette onClose={() => useOverlays.getState().closeSearch()} />}
      {helping && <ShortcutsDialog onClose={() => useOverlays.getState().setHelping(false)} />}
    </div>
  );
}
