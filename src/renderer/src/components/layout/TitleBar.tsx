import { TITLE_BAR_HEIGHT } from '../../../../shared/ipc';
import { Mark } from '../brand/Mark';

/** Replaces the standard Windows title bar; the system draws the window controls over it. */
export function TitleBar() {
  return (
    <div
      style={{ height: TITLE_BAR_HEIGHT }}
      className="flex shrink-0 items-center gap-2 bg-chrome px-3.5 drag-region"
    >
      <Mark size={16} />
      <span aria-hidden className="text-xs font-medium text-muted">
        ASCEND
      </span>
    </div>
  );
}
