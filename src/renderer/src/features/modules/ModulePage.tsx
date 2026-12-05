import { CircleDashed } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { getPage } from '../../navigation';
import { MODULE_PLANS, type ModulePageId } from './modules';

/** The shared layout for modules that have not been built yet. */
export function ModulePage({ id }: { id: ModulePageId }) {
  const page = getPage(id);
  const plan = MODULE_PLANS[id];
  const Icon = page.icon;
  return (
    <div className="grid gap-10 pt-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div>
        <span className="flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
          <Icon size={22} strokeWidth={1.75} aria-hidden />
        </span>
        <h2 className="mt-4 font-display text-2xl font-semibold tracking-tight text-balance">
          {page.summary}
        </h2>
        <p className="mt-3 flex items-center gap-2 text-muted">
          <Badge tone="accent">Phase {plan.phase}</Badge>
          Not available in this build.
        </p>
      </div>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {plan.capabilities.map((capability) => (
          <li key={capability.title} className="flex gap-3 px-5 py-4">
            <CircleDashed size={16} className="mt-0.5 shrink-0 text-faint" aria-hidden />
            <div>
              <h3 className="font-medium">{capability.title}</h3>
              <p className="text-[13px] text-muted">{capability.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
