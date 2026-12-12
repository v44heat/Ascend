import { Dialog } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';
import { SHORTCUT_GROUPS } from '../settings/shortcuts';

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog label="Keyboard shortcuts" onClose={onClose} className="max-w-lg">
      <div className="max-h-[70vh] overflow-y-auto p-5">
        <h2 className="text-base font-semibold">Keyboard shortcuts</h2>
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.title} aria-label={group.title} className="mt-4">
            <h3 className="text-[13px] font-semibold text-muted">{group.title}</h3>
            <dl className="mt-1 divide-y divide-line">
              {group.items.map((shortcut) => (
                <div key={shortcut.keys} className="flex justify-between gap-4 py-2 text-[13px]">
                  <dt className="text-muted">{shortcut.action}</dt>
                  <dd>
                    <kbd className="rounded border border-line-strong bg-raised px-1.5 py-0.5 font-sans text-xs">
                      {shortcut.keys}
                    </kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <div className="mt-5 flex justify-end">
          <Button data-autofocus onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
