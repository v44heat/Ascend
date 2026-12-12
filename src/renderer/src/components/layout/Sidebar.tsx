import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { cn } from '../../lib/cn';
import { PAGES, type PageDefinition } from '../../navigation';
import { useNavigation } from '../../stores/navigation';
import { useSettings } from '../../stores/settings';
import { Mark } from '../brand/Mark';
import { Tooltip } from '../ui/Tooltip';

function NavItem({ page, collapsed }: { page: PageDefinition; collapsed: boolean }) {
  const active = useNavigation((state) => state.page === page.id);
  const navigate = useNavigation((state) => state.navigate);
  const Icon = page.icon;
  return (
    <li>
      <Tooltip label={page.label} side="right" disabled={!collapsed} block>
        <button
          type="button"
          aria-current={active ? 'page' : undefined}
          aria-label={collapsed ? page.label : undefined}
          onClick={() => navigate(page.id)}
          className={cn(
            'flex h-9 w-full items-center gap-3 rounded-lg text-[13.5px] font-medium transition-colors focus-visible:-outline-offset-2',
            collapsed ? 'justify-center' : 'px-3',
            active ? 'bg-accent-soft text-accent-ink' : 'text-muted hover:bg-raised hover:text-ink',
          )}
        >
          <Icon size={17} strokeWidth={active ? 2.1 : 1.75} aria-hidden />
          {!collapsed && <span className="truncate">{page.label}</span>}
        </button>
      </Tooltip>
    </li>
  );
}

export function Sidebar() {
  const collapsed = useSettings((state) => state.settings.sidebarCollapsed);
  const update = useSettings((state) => state.update);
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  const group = (name: PageDefinition['group']) => (
    <ul className="flex flex-col gap-0.5">
      {PAGES.filter((page) => page.group === name).map((page) => (
        <NavItem key={page.id} page={page} collapsed={collapsed} />
      ))}
    </ul>
  );

  return (
    <aside
      aria-label="Sidebar"
      className={cn(
        'flex shrink-0 flex-col overflow-hidden border-r border-line bg-chrome px-3 pb-3 transition-[width] duration-200',
        collapsed ? 'w-16' : 'w-58',
      )}
    >
      <div className={cn('flex h-14 shrink-0 items-center gap-2.5', collapsed ? 'pl-2' : 'pl-3')}>
        <Mark />
        {!collapsed && (
          <span className="font-display text-[15px] font-bold tracking-[0.14em]">ASCEND</span>
        )}
      </div>

      <nav
        aria-label="Main"
        className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto pt-1"
      >
        {group('primary')}
        <div className="mt-auto border-t border-line pt-3">{group('secondary')}</div>
      </nav>

      <div className="mt-2">
        <Tooltip label={toggleLabel} side="right" disabled={!collapsed} block>
          <button
            type="button"
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            onClick={() => void update({ sidebarCollapsed: !collapsed })}
            className={cn(
              'flex h-9 w-full items-center gap-3 rounded-lg text-[13px] text-faint transition-colors hover:bg-raised hover:text-ink',
              collapsed ? 'justify-center' : 'px-3',
            )}
          >
            <ToggleIcon size={17} strokeWidth={1.75} aria-hidden />
            {!collapsed && <span>Collapse</span>}
          </button>
        </Tooltip>
      </div>
    </aside>
  );
}
