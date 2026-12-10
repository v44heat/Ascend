import { app, dialog, type BrowserWindow } from 'electron';
import type { Settings } from '../shared/settings';

interface Options {
  getMode: () => Settings['backgroundMode'];
  minimizeToTray: () => boolean;
  setMode: (mode: 'tray' | 'quit') => void;
  hasPendingReminders: () => boolean;
  showTray: () => void;
}

/**
 * Decides what closing the window means. While reminders are scheduled, ASCEND offers to keep
 * running in the system tray, because it can only show a reminder while it is running.
 */
export class BackgroundController {
  private quitting = false;
  private asking = false;

  constructor(private readonly options: Options) {
    app.on('before-quit', () => (this.quitting = true));
  }

  attach(window: BrowserWindow) {
    // Minimising to the tray hides the window so it leaves the taskbar. The tray icon restores it.
    (window as NodeJS.EventEmitter).on('minimize', (event: Electron.Event) => {
      if (this.quitting || !this.options.minimizeToTray()) return;
      event.preventDefault();
      this.hide(window);
    });
    window.on('close', (event) => {
      if (this.quitting) return;
      const mode = this.options.getMode();
      if (mode === 'quit') return;
      if (mode === 'tray') {
        event.preventDefault();
        this.hide(window);
        return;
      }
      // "ask": with nothing scheduled there is no reason to stay open.
      if (!this.options.hasPendingReminders()) return;
      event.preventDefault();
      void this.ask(window);
    });
  }

  private hide(window: BrowserWindow) {
    this.options.showTray();
    window.hide();
  }

  private async ask(window: BrowserWindow) {
    if (this.asking) return;
    this.asking = true;
    try {
      const { response, checkboxChecked } = await dialog.showMessageBox(window, {
        type: 'question',
        title: 'Keep ASCEND running?',
        message: 'Keep ASCEND running in the system tray?',
        detail:
          'You have reminders scheduled. ASCEND can only show them while it is running. ' +
          'Reminders cannot be delivered while Windows is turned off or asleep.',
        buttons: ['Keep running in the tray', 'Quit ASCEND'],
        defaultId: 0,
        cancelId: 0,
        checkboxLabel: 'Remember my choice',
        noLink: true,
      });
      const keep = response === 0;
      if (checkboxChecked) this.options.setMode(keep ? 'tray' : 'quit');
      if (keep) this.hide(window);
      else app.quit();
    } finally {
      this.asking = false;
    }
  }
}
