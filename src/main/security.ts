import { app, session } from 'electron';
import { isTrustedUrl } from './trusted-origin';

/** Applies navigation, window, webview and permission restrictions to every web contents. */
export function hardenApplication(devServerUrl: string | undefined) {
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-navigate', (event, url) => {
      if (!isTrustedUrl(url, devServerUrl)) event.preventDefault();
    });
    contents.on('will-attach-webview', (event) => event.preventDefault());
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  });
}

/** The renderer needs no web permissions. Native notifications arrive via the main process. */
export function denyWebPermissions() {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  );
  session.defaultSession.setPermissionCheckHandler(() => false);
}

/** Chromium's spell checker downloads dictionaries from Google. ASCEND stays offline. */
export function disableSpellCheckerDownloads() {
  session.defaultSession.setSpellCheckerEnabled(false);
  if (process.platform !== 'darwin') session.defaultSession.setSpellCheckerLanguages([]);
}
