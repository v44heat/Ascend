export const APP_SCHEME = 'app';
export const APP_HOST = 'ascend';
export const APP_URL = `${APP_SCHEME}://${APP_HOST}/index.html`;

/** True only for ASCEND's own bundled pages, or the Vite dev server while developing. */
export function isTrustedUrl(candidate: string, devServerUrl: string | undefined): boolean {
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return false;
  }
  if (url.protocol === `${APP_SCHEME}:`) return url.host === APP_HOST;
  if (!devServerUrl) return false;
  const dev = new URL(devServerUrl);
  return url.protocol === dev.protocol && url.host === dev.host;
}
