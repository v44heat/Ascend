import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

let userData: string;

test.beforeAll(() => (userData = mkdtempSync(join(tmpdir(), 'ascend-e2e-'))));
test.afterAll(() => rmSync(userData, { recursive: true, force: true }));

async function launch(): Promise<ElectronApplication> {
  const env = { ...process.env, ASCEND_USER_DATA: userData } as Record<string, string>;
  delete env['ASCEND_DEV_SERVER_URL'];
  // Chromium's sandbox cannot start as root on Linux (CI containers only).
  const args = process.platform === 'linux' && process.getuid?.() === 0 ? ['--no-sandbox'] : [];
  return electron.launch({ args: [...args, resolve('.')], env });
}

test('runs securely and keeps preferences across a restart', async () => {
  let app = await launch();
  let page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Overview');
  expect(page.url()).toBe('app://ascend/index.html');
  // The spell checker would download dictionaries from the internet.
  expect(await app.evaluate(({ session }) => session.defaultSession.isSpellCheckerEnabled())).toBe(
    false,
  );

  const exposure = await page.evaluate(() => ({
    require: typeof (globalThis as Record<string, unknown>)['require'],
    process: typeof (globalThis as Record<string, unknown>)['process'],
    bridge: Object.keys((globalThis as unknown as { ascend: object }).ascend).sort(),
  }));
  expect(exposure).toEqual({
    require: 'undefined',
    process: 'undefined',
    bridge: ['activity', 'app', 'categories', 'platform', 'settings', 'tasks'],
  });

  const rejected = await page.evaluate(() =>
    (
      globalThis as unknown as {
        ascend: { settings: { update: (value: unknown) => Promise<unknown> } };
      }
    ).ascend.settings.update({ theme: 'neon' }),
  );
  expect(rejected).toMatchObject({ ok: false, error: { code: 'INVALID_REQUEST' } });
  expect(errors).toEqual([]);

  await page.keyboard.press('Control+,');
  await page.getByRole('radio', { name: 'Light' }).click();
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
  await app.close();

  app = await launch();
  page = await app.firstWindow();
  await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await app.close();
});

test('stores tasks in SQLite and keeps them across a restart', async () => {
  let app = await launch();
  let page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Control+n');
  const editor = page.getByRole('dialog', { name: 'New task' });
  await editor.getByLabel('Title').fill('Prepare presentation');
  await editor.getByLabel('Priority').selectOption('critical');
  await editor.getByLabel('New subtask').fill('Draft slides');
  await page.keyboard.press('Control+Enter');
  await expect(editor).toBeHidden();
  await page.keyboard.press('Control+2');
  await page.getByRole('button', { name: 'Complete Prepare presentation' }).click();
  await expect(page.getByText('Task completed')).toBeVisible();
  await app.close();

  app = await launch();
  page = await app.firstWindow();
  // Shortcuts are registered once the interface has rendered.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Control+2');
  await page.getByRole('button', { name: /^Completed/ }).click();
  await expect(page.getByRole('button', { name: /^Prepare presentation/ })).toBeVisible();
  await app.close();
});
