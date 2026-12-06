import { useCallback, useEffect, useState } from 'react';
import { CommandPalette } from '../../features/search/CommandPalette';
import { TaskEditor } from '../../features/tasks/TaskEditor';
import { useShortcuts } from '../../lib/useShortcuts';
import { useNavigation } from '../../stores/navigation';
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

  return (
    <div className="flex min-h-0 flex-1">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onSearch={toggleSearch} />
        {/* Keyed by page so each page starts at the top and fades in. */}
        <main key={page} className="min-h-0 flex-1 overflow-y-auto">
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
