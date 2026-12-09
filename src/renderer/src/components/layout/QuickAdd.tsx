import { BellRing, ListChecks, Plus, Repeat, Target } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import { useHabitView } from '../../stores/habitView';
import { useNavigation } from '../../stores/navigation';
import { useTaskView } from '../../stores/taskView';
import { Button } from '../ui/Button';
import { Popover } from '../ui/Popover';

function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  buttons[(index + step + buttons.length) % buttons.length]?.focus();
}

export function QuickAdd() {
  const navigate = useNavigation((state) => state.navigate);
  const openEditor = useTaskView((state) => state.openEditor);
  const setCreating = useHabitView((state) => state.setCreating);
  return (
    <Popover
      label="Quick add"
      className="w-64 p-1.5"
      trigger={({ open, toggle }) => (
        <Button variant="primary" aria-expanded={open} aria-haspopup="dialog" onClick={toggle}>
          <Plus size={15} aria-hidden />
          Quick add
        </Button>
      )}
    >
      {(close) => (
        <div onKeyDown={moveFocus}>
          <button
            type="button"
            autoFocus
            onClick={() => {
              close();
              openEditor(null);
            }}
            className="flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-[13px] font-medium hover:bg-raised"
          >
            <ListChecks size={15} className="text-accent-ink" aria-hidden />
            <span className="flex-1 text-left">New task</span>
            <kbd className="font-sans text-xs text-faint">Ctrl N</kbd>
          </button>
          <button
            type="button"
            onClick={() => {
              close();
              navigate('reminders');
            }}
            className="flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-[13px] hover:bg-raised"
          >
            <BellRing size={15} className="text-accent-ink" aria-hidden />
            <span className="flex-1 text-left">Reminders</span>
          </button>
          <button
            type="button"
            onClick={() => {
              close();
              navigate('projects');
            }}
            className="flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-[13px] hover:bg-raised"
          >
            <Target size={15} className="text-accent-ink" aria-hidden />
            <span className="flex-1 text-left">Goals &amp; projects</span>
          </button>
          <button
            type="button"
            onClick={() => {
              close();
              setCreating(true);
              navigate('habits');
            }}
            className="flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-[13px] hover:bg-raised"
          >
            <Repeat size={15} className="text-accent-ink" aria-hidden />
            <span className="flex-1 text-left">New habit</span>
          </button>
        </div>
      )}
    </Popover>
  );
}
