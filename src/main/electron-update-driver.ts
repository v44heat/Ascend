import type { UpdateDriver } from './updater';

/**
 * The real driver, built on electron-updater and the GitHub release named in the installed copy's
 * own update settings (written when the installer is built). It is loaded only when an update is
 * wanted. The settings keep every safety default on: no downloads without a request, no
 * pre-releases, no downgrades, and nothing installed unless the person chooses to restart.
 */
export async function createElectronUpdateDriver(): Promise<UpdateDriver> {
  const module = await import('electron-updater');
  const autoUpdater = module.autoUpdater ?? module.default.autoUpdater;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  // electron-updater logs through the console by default; keep it quiet and use our own messages.
  autoUpdater.logger = null;

  return {
    check: async () => {
      const result = await autoUpdater.checkForUpdates();
      return result?.isUpdateAvailable ? { version: result.updateInfo.version } : null;
    },
    download: async (onProgress) => {
      const listener = (progress: { percent: number }) => onProgress(progress.percent);
      autoUpdater.on('download-progress', listener);
      try {
        await autoUpdater.downloadUpdate();
      } finally {
        autoUpdater.removeListener('download-progress', listener);
      }
    },
    // Silent: the person already chose to install. The program starts again when it is done.
    install: () => autoUpdater.quitAndInstall(true, true),
  };
}
