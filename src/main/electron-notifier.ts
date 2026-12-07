import { Notification } from 'electron';
import type { Notifier } from './services/reminder-scheduler';

// A notification that is garbage collected can no longer report a click, so keep it until closed.
const showing = new Set<Notification>();

/** Native Windows notifications. They are shown by the main process, never by a web page. */
export const electronNotifier: Notifier = {
  isSupported: () => Notification.isSupported(),
  show({ title, body, silent, onClick, onFailed }) {
    const notification = new Notification({ title, body, silent });
    showing.add(notification);
    notification.on('click', onClick);
    notification.on('failed', (_event, error) =>
      onFailed(error || 'Windows refused the notification.'),
    );
    notification.on('close', () => showing.delete(notification));
    notification.show();
  },
};
