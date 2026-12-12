export interface ShortcutGroup {
  title: string;
  items: readonly { keys: string; action: string }[];
}

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    title: 'Anywhere',
    items: [
      { keys: 'Ctrl K', action: 'Search everything and run commands' },
      { keys: 'Ctrl /', action: 'Show keyboard shortcuts' },
      { keys: 'Ctrl N', action: 'Add a task' },
      { keys: 'Ctrl 1 – 7', action: 'Open a main page, in sidebar order' },
      { keys: 'Ctrl ,', action: 'Open Settings' },
      { keys: 'Ctrl B', action: 'Collapse or expand the sidebar' },
      { keys: 'Esc', action: 'Close the open dialog or panel' },
    ],
  },
  {
    title: 'Task list',
    items: [
      { keys: '↑ ↓', action: 'Move between tasks' },
      { keys: 'Enter', action: 'Open the focused task' },
      { keys: 'Home End', action: 'Jump to the first or last task' },
      { keys: 'Ctrl Enter', action: 'Save the task being edited' },
    ],
  },
  {
    title: 'Calendar',
    items: [
      { keys: 'Alt ← →', action: 'Move the focused deadline a day earlier or later' },
      { keys: 'Alt ↑ ↓', action: 'Move the focused deadline a week earlier or later' },
      { keys: 'Drag', action: 'Drop a deadline on another day to reschedule it' },
    ],
  },
];

/** Every shortcut in one list, for the Settings page. */
export const SHORTCUTS = SHORTCUT_GROUPS.flatMap((group) => group.items);
