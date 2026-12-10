import { join } from 'node:path';
import { BrowserWindow, nativeTheme } from 'electron';
import { TITLE_BAR_HEIGHT } from '../shared/ipc';
import type { WindowState } from './window-state';
import { APP_URL } from './trusted-origin';

function chromeColors() {
  return nativeTheme.shouldUseDarkColors
    ? { background: '#111216', symbol: '#c9ccd8' }
    : { background: '#eceef3', symbol: '#2b2e3b' };
}

export function createMainWindow(options: {
  devServerUrl: string | undefined;
  isPackaged: boolean;
  /** False when ASCEND starts in the tray and should not open a window yet. */
  showOnReady?: boolean;
  /** Where the window was last, already checked against the connected screens. */
  restore?: WindowState | null;
  alwaysOnTop?: boolean;
}): BrowserWindow {
  const colors = chromeColors();
  const isWindows = process.platform === 'win32';

  const window = new BrowserWindow({
    width: options.restore?.width ?? 1280,
    height: options.restore?.height ?? 820,
    ...(options.restore && { x: options.restore.x, y: options.restore.y }),
    alwaysOnTop: options.alwaysOnTop === true,
    minWidth: 940,
    minHeight: 620,
    show: false,
    title: 'ASCEND',
    backgroundColor: colors.background,
    autoHideMenuBar: true,
    ...(isWindows && {
      titleBarStyle: 'hidden' as const,
      titleBarOverlay: {
        color: colors.background,
        symbolColor: colors.symbol,
        height: TITLE_BAR_HEIGHT,
      },
    }),
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !options.isPackaged,
      spellcheck: false,
    },
  });

  const syncChrome = () => {
    const next = chromeColors();
    window.setBackgroundColor(next.background);
    if (isWindows) {
      window.setTitleBarOverlay({ color: next.background, symbolColor: next.symbol });
    }
  };
  nativeTheme.on('updated', syncChrome);
  window.once('closed', () => nativeTheme.off('updated', syncChrome));
  if (options.restore?.maximized) window.maximize();
  window.once('ready-to-show', () => {
    if (options.showOnReady !== false) window.show();
  });

  window.loadURL(options.devServerUrl ?? APP_URL).catch((error: unknown) => {
    console.error('Failed to load the ASCEND interface.', error);
    window.show();
  });

  return window;
}
