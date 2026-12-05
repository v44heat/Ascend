import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createHandler } from '../../src/main/ipc/create-handler';
import { isTrustedUrl } from '../../src/main/trusted-origin';
import { buildCsp } from '../../src/shared/csp';
import { settingsPatchSchema } from '../../src/shared/settings';

vi.mock('electron', () => ({ protocol: {} }));
const { resolveAssetPath } = await import('../../src/main/protocol');

describe('isTrustedUrl', () => {
  const dev = 'http://127.0.0.1:5173/';

  it('trusts the bundled application', () => {
    expect(isTrustedUrl('app://ascend/index.html', undefined)).toBe(true);
  });

  it('trusts the dev server only when one is configured', () => {
    expect(isTrustedUrl(`${dev}index.html`, dev)).toBe(true);
    expect(isTrustedUrl(`${dev}index.html`, undefined)).toBe(false);
  });

  it.each([
    'https://example.com',
    'file:///C:/Windows/index.html',
    'app://evil/index.html',
    'http://127.0.0.1:5174/',
    'http://127.0.0.1.evil.test:5173/',
    '',
  ])('rejects %j', (url) => expect(isTrustedUrl(url, dev)).toBe(false));
});

describe('createHandler', () => {
  const run = vi.fn(() => 'done');
  const handler = createHandler({
    schema: settingsPatchSchema,
    isTrustedSender: (url) => url === 'app://ascend/',
    run,
  });

  it('refuses untrusted senders without running the operation', async () => {
    const result = await handler('https://example.com', { theme: 'light' });
    expect(result).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(run).not.toHaveBeenCalled();
  });

  it('refuses invalid input without running the operation', async () => {
    const result = await handler('app://ascend/', { theme: 'neon' });
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_REQUEST' } });
    expect(run).not.toHaveBeenCalled();
  });

  it('returns data for a valid request', async () => {
    expect(await handler('app://ascend/', { theme: 'light' })).toEqual({ ok: true, data: 'done' });
  });

  it('hides internal error details from the renderer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    run.mockImplementationOnce(() => {
      throw new Error('EACCES C:\\secret\\path');
    });
    const result = await handler('app://ascend/', { theme: 'light' });
    expect(result).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
    expect(JSON.stringify(result)).not.toContain('secret');
  });
});

describe('resolveAssetPath', () => {
  const root = resolve('dist', 'renderer');

  it('resolves files inside the renderer folder', () => {
    expect(resolveAssetPath(root, '/assets/app.js')).toBe(join(root, 'assets', 'app.js'));
  });

  it.each(['/..%2F..%2Fpackage.json', '/%2e%2e%2f%2e%2e%2fsecret', '/%E0%A4%A', '/..'])(
    'refuses %s',
    (path) => expect(resolveAssetPath(root, path)).toBeNull(),
  );
});

describe('buildCsp', () => {
  it('allows no inline or remote scripts and no connections in production', () => {
    const policy = buildCsp(false);
    expect(policy).toContain("script-src 'self';");
    expect(policy).toContain("connect-src 'none'");
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toMatch(/https?:|unsafe-eval/);
  });
});
