import { Search, Settings } from 'lucide-react';
import { getPage } from '../../navigation';
import { useNavigation } from '../../stores/navigation';
import { IconButton } from '../ui/IconButton';
import { Clock } from './Clock';
import { Notifications } from './Notifications';
import { QuickAdd } from './QuickAdd';

export function Header({ onSearch }: { onSearch: () => void }) {
  const page = useNavigation((state) => state.page);
  const navigate = useNavigation((state) => state.navigate);

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-6">
      <h1
        id="page-title"
        tabIndex={-1}
        className="min-w-0 flex-1 truncate font-display text-[17px] font-semibold outline-none"
      >
        {getPage(page).label}
      </h1>
      <button
        type="button"
        onClick={onSearch}
        className="flex h-8 w-40 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-faint transition-colors hover:border-line-strong xl:w-64"
      >
        <Search size={14} aria-hidden />
        <span className="flex-1 text-left">Search</span>
        <kbd className="font-sans text-xs">Ctrl K</kbd>
      </button>
      <QuickAdd />
      <div className="flex items-center gap-0.5">
        <Notifications />
        <IconButton label="Settings" icon={Settings} onClick={() => navigate('settings')} />
      </div>
      <div className="h-6 w-px bg-line" />
      <Clock />
    </header>
  );
}
