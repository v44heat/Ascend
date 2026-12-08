import { dialog, shell, type BrowserWindow } from 'electron';
import type { LinkActions } from './ipc/register';

/**
 * The only ways ASCEND reaches outside itself for a saved link. A web link opens in the default
 * browser. A file is revealed in its folder, never launched, so a stored path cannot run a program.
 */
export function createLinkActions(getWindow: () => BrowserWindow | null): LinkActions {
  return {
    openWeb: (url) => shell.openExternal(url, { activate: true }),
    showFile: (path) => shell.showItemInFolder(path),
    chooseFile: async () => {
      const window = getWindow();
      const options = { title: 'Choose a file to link', properties: ['openFile' as const] };
      const result = window
        ? await dialog.showOpenDialog(window, options)
        : await dialog.showOpenDialog(options);
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
  };
}
