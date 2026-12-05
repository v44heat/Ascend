import { BellRing, ListChecks, Plus, Repeat, Target, type LucideIcon } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import type { PageId } from '../../navigation';
import { useNavigation } from '../../stores/navigation';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Popover } from '../ui/Popover';

const ITEMS: { label: string; icon: LucideIcon; page: PageId; phase: number }[] = [
  { label: 'Task', icon: ListChecks, page: 'tasks', phase: 2 },
  { label: 'Reminder', icon: BellRing, page: 'reminders', phase: 3 },
  { label: 'Goal or project', icon: Target, page: 'projects', phase: 4 },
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
          <p className="px-2.5 pt-1.5 pb-2 text-xs text-muted">
            Creating items is added module by module. Open one to see its plan.
          </p>
          {ITEMS.map(({ label, icon: Icon, page, phase }, index) => (
            <button
              key={page}
              type="button"
              autoFocus={index === 0}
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
