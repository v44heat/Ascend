import {
  CalendarCheck,
  DatabaseBackup,
  Keyboard,
  Monitor,
  Moon,
  PanelLeft,
  Plus,
  Repeat,
  Sun,
  Target,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { PAGES } from '../../navigation';
import { errorMessage, unwrap } from '../../lib/api';
import { useCalendar } from '../../stores/calendar';
import { useHabitView } from '../../stores/habitView';
import { useNavigation } from '../../stores/navigation';
import { useOverlays } from '../../stores/overlays';
import { useProjectView } from '../../stores/projectView';
import { useSettings } from '../../stores/settings';
import { useTaskView } from '../../stores/taskView';
import { useToasts } from '../../stores/toasts';

export interface Command {
  id: string;
  label: string;
  group: string;
  keywords: string;
  icon: LucideIcon;
  run: () => void;
}

async function backupNow() {
  const { push } = useToasts.getState();
  try {
    const backup = await unwrap(window.ascend.backup.create());
    push({ tone: 'success', title: 'Backup created', detail: backup.name });
  } catch (error) {
    push({ tone: 'error', title: 'Could not create the backup', detail: errorMessage(error) });
  }
}

export function buildCommands(): Command[] {
  const setTheme = (theme: 'dark' | 'light' | 'system') => () =>
    void useSettings.getState().update({ theme });
  const startProjectDialog = (kind: 'goal' | 'project') => () => {
    useProjectView.getState().close();
    useProjectView.getState().setShowArchived(false);
    useProjectView.getState().setPending(kind);
    useNavigation.getState().navigate('projects');
  };

  return [
    ...PAGES.map((page): Command => ({
      id: `page:${page.id}`,
      label: page.label,
      group: 'Pages',
      keywords: page.summary,
      icon: page.icon,
      run: () => useNavigation.getState().navigate(page.id),
    })),
    {
      id: 'task:new',
      label: 'New task',
      group: 'Quick actions',
      keywords: 'add create todo',
      icon: Plus,
      run: () => useTaskView.getState().openEditor(null),
    },
    {
      id: 'project:new',
      label: 'New project',
      group: 'Quick actions',
      keywords: 'add create milestones',
      icon: Target,
      run: startProjectDialog('project'),
    },
    {
      id: 'goal:new',
      label: 'New goal',
      group: 'Quick actions',
      keywords: 'add create objective',
      icon: Trophy,
      run: startProjectDialog('goal'),
    },
    {
      id: 'habit:new',
      label: 'New habit',
      group: 'Quick actions',
      keywords: 'add create routine streak',
      icon: Repeat,
      run: () => {
        useHabitView.getState().close();
        useHabitView.getState().setCreating(true);
        useNavigation.getState().navigate('habits');
      },
    },
    {
      id: 'calendar:today',
      label: 'Go to today on the calendar',
      group: 'Quick actions',
      keywords: 'schedule date now',
      icon: CalendarCheck,
      run: () => {
        useCalendar.getState().today();
        useNavigation.getState().navigate('calendar');
      },
    },
    {
      id: 'backup:create',
      label: 'Create a backup now',
      group: 'Quick actions',
      keywords: 'save copy data safe',
      icon: DatabaseBackup,
      run: () => void backupNow(),
    },
    {
      id: 'shortcuts:help',
      label: 'Keyboard shortcuts',
      group: 'Quick actions',
      keywords: 'keys help hotkeys',
      icon: Keyboard,
      run: () => useOverlays.getState().setHelping(true),
    },
    {
      id: 'theme:dark',
      label: 'Use dark theme',
      group: 'Appearance',
      keywords: 'appearance mode',
      icon: Moon,
      run: setTheme('dark'),
    },
    {
      id: 'theme:light',
      label: 'Use light theme',
      group: 'Appearance',
      keywords: 'appearance mode',
      icon: Sun,
      run: setTheme('light'),
    },
    {
      id: 'theme:system',
      label: 'Match Windows theme',
      group: 'Appearance',
      keywords: 'appearance system mode',
      icon: Monitor,
      run: setTheme('system'),
    },
    {
      id: 'sidebar:toggle',
      label: 'Toggle sidebar',
      group: 'Appearance',
      keywords: 'collapse expand navigation',
      icon: PanelLeft,
      run: () => {
        const { settings, update } = useSettings.getState();
        void update({ sidebarCollapsed: !settings.sidebarCollapsed });
      },
    },
  ];
}

/** Every word typed must appear in the command's label or keywords. Label matches rank first. */
export function filterCommands(commands: Command[], query: string): Command[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return commands;
  const matches = commands.filter((command) => {
    const text = `${command.label} ${command.keywords}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const inLabel = (command: Command) =>
    words.every((word) => command.label.toLowerCase().includes(word));
  return [...matches.filter(inLabel), ...matches.filter((command) => !inLabel(command))];
}

/** What choosing a search result does: open the item where it lives. */
export function openResult(result: {
  kind: 'task' | 'project' | 'goal' | 'milestone' | 'habit';
  id: string;
  projectId: string | null;
}): void {
  const navigate = useNavigation.getState().navigate;
  switch (result.kind) {
    case 'task':
      useTaskView.getState().openEditor(result.id);
      break;
    case 'project':
      useProjectView.getState().open(result.id);
      navigate('projects');
      break;
    case 'milestone':
      if (result.projectId) useProjectView.getState().open(result.projectId, result.id);
      navigate('projects');
      break;
    case 'goal':
      useProjectView.getState().close();
      useProjectView.getState().setShowArchived(false);
      navigate('projects');
      break;
    case 'habit':
      useHabitView.getState().open(result.id);
      navigate('habits');
      break;
  }
}
