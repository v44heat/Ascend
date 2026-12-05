import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { protocol } from 'electron';
import { buildCsp } from '../shared/csp';
import { APP_HOST, APP_SCHEME } from './trusted-origin';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

/** Must run before the app is ready. */
export function registerAppScheme() {
  protocol.registerSchemesAsPrivileged([
    { scheme: APP_SCHEME, privileges: { standard: true, secure: true } },
  ]);
}

/** Maps a request path to a file inside `root`, or null if it would escape that folder. */
export function resolveAssetPath(root: string, requestPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  const base = normalize(root);
  const target = join(base, decoded);
  return target.startsWith(base + sep) ? target : null;
}

/** Serves the built renderer from app://ascend/ instead of file://. */
export function serveRenderer(rendererRoot: string) {
  protocol.handle(APP_SCHEME, async (request) => {
    const url = new URL(request.url);
    const filePath = url.host === APP_HOST ? resolveAssetPath(rendererRoot, url.pathname) : null;
    if (!filePath) return new Response('Forbidden', { status: 403 });
    try {
      const body = await readFile(filePath);
      return new Response(new Uint8Array(body), {
        headers: {
          'Content-Type': MIME_TYPES[extname(filePath)] ?? 'application/octet-stream',
          'Content-Security-Policy': buildCsp(false),
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}
