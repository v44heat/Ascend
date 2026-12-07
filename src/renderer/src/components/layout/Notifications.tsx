import { Bell, BellOff } from 'lucide-react';
import { AttentionItem } from '../../features/reminders/ReminderItem';
import { useNavigation } from '../../stores/navigation';
import { selectAttentionCount, useReminders } from '../../stores/reminders';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { IconButton } from '../ui/IconButton';
import { Popover } from '../ui/Popover';

export function Notifications() {
  const count = useReminders(selectAttentionCount);
  const attention = useReminders((state) => state.snapshot.attention);
  const navigate = useNavigation((state) => state.navigate);

  return (
    <Popover
      label="Notifications"
      className="w-[26rem] max-w-[calc(100vw-2rem)]"
      trigger={({ open, toggle }) => (
        <span className="relative">
          <IconButton
            label={count > 0 ? `Notifications, ${count} waiting` : 'Notifications'}
            icon={Bell}
            aria-expanded={open}
            onClick={toggle}
          />
          {count > 0 && (
            <span
              aria-hidden
              className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white"
            >
              {count > 9 ? '9+' : count}
            </span>
          )}
        </span>
      )}
    >
      {(close) =>
        attention.length === 0 ? (
          <div className="py-6">
            <EmptyState
              icon={BellOff}
              title="No notifications"
              action={
                <Button
                  onClick={() => {
                    close();
                    navigate('reminders');
                  }}
                >
                  Open reminders
                </Button>
              }
            >
              Reminders that have gone off wait here until you snooze or dismiss them.
            </EmptyState>
          </div>
        ) : (
          <div>
            <ul className="max-h-96 divide-y divide-line overflow-y-auto px-4 py-3">
              {attention.map((notice) => (
                <AttentionItem key={notice.id} notice={notice} />
              ))}
            </ul>
            <div className="border-t border-line p-2">
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => {
                  close();
                  navigate('reminders');
                }}
              >
                Open reminders
              </Button>
            </div>
          </div>
        )
      }
    </Popover>
  );
}
