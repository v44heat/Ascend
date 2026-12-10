import { useCallback, useEffect, useState } from 'react';
import { CommandPalette } from '../../features/search/CommandPalette';
import { TaskEditor } from '../../features/tasks/TaskEditor';
import { useShortcuts } from '../../lib/useShortcuts';
import { useNavigation } from '../../stores/navigation';
import { useSettings } from '../../stores/settings';
import { useTaskView } from '../../stores/taskView';
import { useHabits } from '../../stores/habits';
import { useProjects } from '../../stores/projects';
import { useReminders } from '../../stores/reminders';
import { useTasks } from '../../stores/tasks';
import { Header } from './Header';
import { PageContent } from './PageContent';
import { Sidebar } from './Sidebar';

export function AppShell() {
  const page = useNavigation((state) => state.page);
  const [searching, setSearching] = useState(false);
  const toggleSearch = useCallback(() => setSearching((value) => !value), []);
  useShortcuts(toggleSearch);
  const loadTasks = useTasks((state) => state.load);
  useEffect(() => void loadTasks(), [loadTasks]);
  const loadProjects = useProjects((state) => state.load);
  useEffect(() => void loadProjects(), [loadProjects]);
  const loadHabits = useHabits((state) => state.load);
  useEffect(() => void loadHabits(), [loadHabits]);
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
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onSearch={toggleSearch} />
        {/* Keyed by page so each page starts at the top and fades in. */}
        <main key={`${page}-${formats}`} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-6xl p-6 page-enter">
            <PageContent page={page} />
          </div>
        </main>
      </div>
      <TaskEditor />
      {searching && <CommandPalette onClose={() => setSearching(false)} />}
    </div>
  );
}
