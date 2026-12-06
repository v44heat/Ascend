import { Monitor, Moon, PanelLeft, Plus, Sun, type LucideIcon } from 'lucide-react';
import { PAGES } from '../../navigation';
import { useNavigation } from '../../stores/navigation';
import { useSettings } from '../../stores/settings';
import { useTaskView } from '../../stores/taskView';

export interface Command {
  id: string;
  label: string;
  group: 'Pages' | 'Actions';
  keywords: string;
  icon: LucideIcon;
  run: () => void;
}

export function buildCommands(): Command[] {
  const setTheme = (theme: 'dark' | 'light' | 'system') => () =>
    void useSettings.getState().update({ theme });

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
      group: 'Actions',
      keywords: 'add create todo',
      icon: Plus,
      run: () => useTaskView.getState().openEditor(null),
    },
    {
      id: 'theme:dark',
      label: 'Use dark theme',
      group: 'Actions',
      keywords: 'appearance mode',
      icon: Moon,
      run: setTheme('dark'),
    },
    {
      id: 'theme:light',
      label: 'Use light theme',
      group: 'Actions',
      keywords: 'appearance mode',
      icon: Sun,
      run: setTheme('light'),
    },
    {
      id: 'theme:system',
      label: 'Match Windows theme',
      group: 'Actions',
      keywords: 'appearance system mode',
      icon: Monitor,
      run: setTheme('system'),
    },
    {
      id: 'sidebar:toggle',
      label: 'Toggle sidebar',
      group: 'Actions',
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
