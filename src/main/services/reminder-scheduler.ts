import type { ReminderNotice } from '../../shared/reminders';
import {
  groupedNotification,
  privateNotification,
  singleNotification,
  type NotificationContent,
} from './notification-text';
import type { DueReminder, ReminderService } from './reminder-service';

/** What the scheduler needs from the operating system. Electron provides it in the app. */
export interface Notifier {
  isSupported(): boolean;
  show(
    content: NotificationContent & {
      silent: boolean;
      onClick: () => void;
      onFailed: (message: string) => void;
    },
  ): void;
}

export interface SchedulerOptions {
  service: ReminderService;
  notifier: Notifier;
  /** Whether notifications should play a sound. Read each time, so a change applies at once. */
  soundEnabled: () => boolean;
  /** When false, reminders are still recorded and shown in ASCEND but Windows shows nothing. */
  notificationsEnabled?: () => boolean;
  /** When false, notifications do not name the task, so nothing private shows on screen. */
  showDetails?: () => boolean;
  /** Called when a reminder has fired, so open windows can update. */
  onFired: (notices: ReminderNotice[]) => void;
  /** Called when the person clicks a notification. */
  onOpen: () => void;
  now?: () => Date;
  setTimer?: (run: () => void, delay: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /** The longest the scheduler waits before looking again. Covers sleep and clock changes. */
  maxDelayMs?: number;
}

const GROUP_ABOVE = 3;

/**
 * Runs in the main process for as long as the application does, whether or not a window is open.
 * Everything it knows comes from the database, so it picks up exactly where it left off after a
 * restart. It never relies on the renderer.
 */
export class ReminderScheduler {
  private timer: unknown;
  private readonly now: () => Date;
  private readonly setTimer: (run: () => void, delay: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;
  private readonly maxDelay: number;
  private stopped = true;

  constructor(private readonly options: SchedulerOptions) {
    this.now = options.now ?? (() => new Date());
    this.setTimer = options.setTimer ?? ((run, delay) => setTimeout(run, delay));
    this.clearTimer = options.clearTimer ?? ((handle) => clearTimeout(handle as NodeJS.Timeout));
    this.maxDelay = options.maxDelayMs ?? 30_000;
  }

  /** Delivers anything that came due while the app was closed, then starts waiting. */
  start() {
    this.stopped = false;
    this.reconcile();
  }

  stop() {
    this.stopped = true;
    if (this.timer !== undefined) this.clearTimer(this.timer);
    this.timer = undefined;
  }

  /**
   * Looks at the database again. Called after tasks or reminders change, when the computer wakes
   * up, and by the timer.
   */
  reconcile() {
    if (this.stopped) return;
    if (this.timer !== undefined) this.clearTimer(this.timer);
    this.timer = undefined;
    try {
      const due = this.options.service.collectDue();
      if (due.length > 0) this.deliver(due);
    } catch (error) {
      // A failure must not stop later reminders: log it and try again on the next tick.
      console.error('Reminders could not be checked.', error);
    }
    this.arm();
  }

  private arm() {
    if (this.stopped) return;
    let delay = this.maxDelay;
    try {
      const next = this.options.service.nextDueAt();
      if (next) delay = Math.min(delay, Math.max(next.getTime() - this.now().getTime(), 250));
    } catch (error) {
      console.error('The next reminder could not be found.', error);
    }
    this.timer = this.setTimer(() => this.reconcile(), delay);
  }

  private deliver(due: DueReminder[]) {
    this.options.onFired(due);
    const now = this.now();
    const onTime = due.filter((reminder) => !reminder.missed);
    const missed = due.filter((reminder) => reminder.missed);

    if (this.options.notificationsEnabled && !this.options.notificationsEnabled()) return;
    if (onTime.length <= GROUP_ABOVE) {
      for (const reminder of onTime) this.show(singleNotification(reminder, now), [reminder]);
    } else {
      this.show(groupedNotification(onTime, false), onTime);
    }
    if (missed.length > 0) this.show(groupedNotification(missed, true), missed, true);
  }

  private show(shown: NotificationContent, reminders: DueReminder[], missed = false) {
    const content =
      this.options.showDetails && !this.options.showDetails()
        ? privateNotification(reminders.length, missed)
        : shown;
    const logIds = reminders.map((reminder) => reminder.logId);
    const fail = (message: string) => {
      try {
        this.options.service.markUndelivered(logIds, message);
        this.options.onFired(reminders);
      } catch (error) {
        console.error('The notification failure could not be recorded.', error);
      }
    };
    if (!this.options.notifier.isSupported()) {
      fail('Windows notifications are not available.');
      return;
    }
    try {
      this.options.notifier.show({
        ...content,
        silent: !this.options.soundEnabled(),
        onClick: this.options.onOpen,
        onFailed: fail,
      });
    } catch (error) {
      console.error('A notification could not be shown.', error);
      fail('The notification could not be shown.');
    }
  }
}
