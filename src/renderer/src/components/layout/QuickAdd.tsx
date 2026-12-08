import { BellRing, ListChecks, Plus, Repeat, Target, type LucideIcon } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import type { PageId } from '../../navigation';
import { useNavigation } from '../../stores/navigation';
import { useTaskView } from '../../stores/taskView';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Popover } from '../ui/Popover';

// Modules that cannot create records yet open their page instead.
const PLANNED: { label: string; icon: LucideIcon; page: PageId; phase: number }[] = [
  { label: 'Habit', icon: Repeat, page: 'habits', phase: 5 },
];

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
          <p className="mt-1 border-t border-line px-2.5 pt-2 pb-1 text-xs text-muted">
            Coming in later phases
          </p>
          {PLANNED.map(({ label, icon: Icon, page, phase }) => (
            <button
              key={page}
              type="button"
              onClick={() => {
                navigate(page);
                close();
              }}
              className="flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-[13px] hover:bg-raised"
            >
              <Icon size={15} className="text-muted" aria-hidden />
              <span className="flex-1 text-left">{label}</span>
              <Badge>Phase {phase}</Badge>
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}
