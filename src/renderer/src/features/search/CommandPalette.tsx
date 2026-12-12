import {
  CircleDashed,
  Flag,
  ListChecks,
  Repeat,
  Search,
  Target,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { MIN_QUERY, type SearchKind, type SearchResult } from '../../../../shared/search';
import { Dialog } from '../../components/ui/Dialog';
import { cn } from '../../lib/cn';
import { errorMessage, unwrap } from '../../lib/api';
import { buildCommands, filterCommands, openResult } from './commands';

interface Item {
  id: string;
  label: string;
  detail?: string;
  group: string;
  icon: LucideIcon;
  muted?: boolean;
  run: () => void;
}

const KIND_LABEL: Record<SearchKind, string> = {
  task: 'Tasks',
  project: 'Projects',
  goal: 'Goals',
  milestone: 'Milestones',
  habit: 'Habits',
};
const KIND_ICON: Record<SearchKind, LucideIcon> = {
  task: ListChecks,
  project: Target,
  goal: Trophy,
  milestone: Flag,
  habit: Repeat,
};
const KIND_ORDER: SearchKind[] = ['task', 'project', 'milestone', 'goal', 'habit'];
const DEBOUNCE_MS = 150;

function toItem(result: SearchResult): Item {
  return {
    id: `result:${result.kind}:${result.id}`,
    label: result.title,
    detail: result.detail,
    group: KIND_LABEL[result.kind],
    icon: result.done || result.archived ? CircleDashed : KIND_ICON[result.kind],
    muted: result.done || result.archived,
    run: () => openResult(result),
  };
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [found, setFound] = useState<{ query: string; results: SearchResult[] } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const commands = useMemo(() => buildCommands(), []);

  const term = query.trim();
  const searchable = term.length >= MIN_QUERY;

  // Data is searched in the main process after a short pause in typing.
  useEffect(() => {
    if (!searchable) return;
    let current = true;
    const timer = window.setTimeout(() => {
      unwrap(window.ascend.search.query(term))
        .then((results) => {
          if (!current) return;
          setFound({ query: term, results });
          setFailure(null);
        })
        .catch((error: unknown) => {
          if (current) setFailure(errorMessage(error));
        });
    }, DEBOUNCE_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [term, searchable]);

  const waiting = searchable && found?.query !== term && !failure;
  const items = useMemo<Item[]>(() => {
    const matched = filterCommands(commands, query).map((command): Item => ({
      ...command,
      detail: undefined,
    }));
    const results = searchable && found?.query === term ? found.results : [];
    const data = KIND_ORDER.flatMap((kind) =>
      results.filter((result) => result.kind === kind).map(toItem),
    );
    // Typing a name is mostly looking for an item, so those come before commands.
    return [...data, ...matched];
  }, [commands, query, searchable, found, term]);

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [index]);

  const run = (item: Item) => {
    onClose();
    // Run after the palette has returned focus, so a dialog the item opens keeps it.
    queueMicrotask(item.run);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && items.length > 0) {
      event.preventDefault();
      setIndex((current) => (current + step + items.length) % items.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = items[Math.min(index, items.length - 1)];
      if (item) run(item);
    }
  };

  const status = failure
    ? `Search failed. ${failure}`
    : waiting
      ? 'Searching'
      : items.length === 0
        ? 'No results'
        : `${items.length} result${items.length === 1 ? '' : 's'}`;
  const selected = Math.min(index, Math.max(items.length - 1, 0));

  return (
    <Dialog label="Search ASCEND" onClose={onClose} className="max-w-xl">
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search size={16} className="text-faint" aria-hidden />
        <input
          data-autofocus
          role="combobox"
          aria-label="Search tasks, projects, habits and actions"
          aria-expanded="true"
          aria-controls="command-results"
          aria-activedescendant={items[selected]?.id}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search tasks, projects, habits and actions"
          className="h-12 flex-1 bg-transparent outline-none placeholder:text-faint"
        />
        <kbd className="font-sans text-xs text-faint">Esc</kbd>
      </div>
      <ul ref={list} id="command-results" role="listbox" className="max-h-80 overflow-y-auto p-1.5">
        {items.map((item, position) => {
          const Icon = item.icon;
          const active = position === selected;
          return (
            <li
              key={item.id}
              id={item.id}
              role="option"
              aria-selected={active}
              onPointerMove={() => setIndex(position)}
              onClick={() => run(item)}
              className={cn(
                'flex h-9 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-[13px]',
                active && 'bg-accent-soft text-accent-ink',
                item.muted && !active && 'text-muted',
              )}
            >
              <Icon size={15} aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                {item.label}
                {item.detail && <span className="ml-2 text-xs text-faint">{item.detail}</span>}
              </span>
              <span className="shrink-0 text-xs text-faint">{item.group}</span>
            </li>
          );
        })}
        {items.length === 0 && !waiting && (
          <li role="presentation" className="px-3 py-8 text-center text-[13px] text-muted">
            {failure
              ? `Search is unavailable. ${failure}`
              : searchable
                ? `Nothing matches “${term}”. Check the spelling or try fewer words.`
                : `Nothing matches “${query}”. Try a page name or “theme”.`}
          </li>
        )}
      </ul>
      <p role="status" className="sr-only">
        {status}
      </p>
    </Dialog>
  );
}
