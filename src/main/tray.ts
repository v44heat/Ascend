import { Menu, nativeImage, Tray } from 'electron';
import { TRAY_ICON_PNG_BASE64 } from './tray-icon';

export interface TrayActions {
  open: () => void;
  openReminders: () => void;
  quit: () => void;
}

/** The notification-area icon that keeps ASCEND reachable while its window is hidden. */
export class TrayController {
  private tray: Tray | null = null;

  constructor(private readonly actions: TrayActions) {}

  ensure() {
    if (this.tray) return;
    const icon = nativeImage.createFromBuffer(Buffer.from(TRAY_ICON_PNG_BASE64, 'base64'));
    const tray = new Tray(icon.resize({ width: 16, height: 16, quality: 'best' }));
    tray.setToolTip('ASCEND');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Open ASCEND', click: this.actions.open },
        { label: 'Reminders', click: this.actions.openReminders },
        { type: 'separator' },
        { label: 'Quit ASCEND', click: this.actions.quit },
      ]),
    );
    tray.on('click', this.actions.open);
    this.tray = tray;
  }

  get isActive() {
    return this.tray !== null;
  }

  remove() {
    this.tray?.destroy();
    this.tray = null;
  }
}
