import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Dialog } from '../../components/ui/Dialog';
import { cn } from '../../lib/cn';
import { buildCommands, filterCommands, type Command } from './commands';

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const commands = useMemo(() => buildCommands(), []);
  const results = filterCommands(commands, query);

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [index]);

  const run = (command: Command) => {
    onClose();
    // Run after the palette has returned focus, so a dialog the command opens keeps it.
    queueMicrotask(command.run);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && results.length > 0) {
      event.preventDefault();
      setIndex((current) => (current + step + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const command = results[index];
      if (command) run(command);
    }
  };

  return (
    <Dialog label="Search ASCEND" onClose={onClose} className="max-w-xl">
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search size={16} className="text-faint" aria-hidden />
        <input
          data-autofocus
          role="combobox"
          aria-label="Search pages and actions"
          aria-expanded="true"
          aria-controls="command-results"
          aria-activedescendant={results[index]?.id}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search pages and actions"
          className="h-12 flex-1 bg-transparent outline-none placeholder:text-faint"
        />
        <kbd className="font-sans text-xs text-faint">Esc</kbd>
      </div>
      <ul ref={list} id="command-results" role="listbox" className="max-h-80 overflow-y-auto p-1.5">
        {results.map((command, position) => {
          const Icon = command.icon;
          const selected = position === index;
          return (
            <li
              key={command.id}
              id={command.id}
              role="option"
              aria-selected={selected}
              onPointerMove={() => setIndex(position)}
              onClick={() => run(command)}
              className={cn(
                'flex h-9 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-[13px]',
                selected && 'bg-accent-soft text-accent-ink',
              )}
            >
              <Icon size={15} aria-hidden />
              <span className="flex-1">{command.label}</span>
              <span className="text-xs text-faint">{command.group}</span>
            </li>
          );
        })}
        {results.length === 0 && (
          <li className="px-3 py-8 text-center text-[13px] text-muted">
            Nothing matches “{query}”. Try a page name or “theme”.
          </li>
        )}
      </ul>
    </Dialog>
  );
}
