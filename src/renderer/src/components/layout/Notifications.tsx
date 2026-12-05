import { Bell, BellOff } from 'lucide-react';
import { EmptyState } from '../ui/EmptyState';
import { IconButton } from '../ui/IconButton';
import { Popover } from '../ui/Popover';

export function Notifications() {
  return (
    <Popover
      label="Notifications"
      className="w-80"
      trigger={({ open, toggle }) => (
        <IconButton label="Notifications" icon={Bell} aria-expanded={open} onClick={toggle} />
      )}
    >
      {() => (
        <EmptyState icon={BellOff} title="No notifications">
          Reminders and Windows notifications arrive in Phase 3. Delivered ones will be listed here.
        </EmptyState>
      )}
    </Popover>
  );
}
