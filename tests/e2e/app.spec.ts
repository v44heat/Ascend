import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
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

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Today');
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
    bridge: [
      'activity',
      'analytics',
      'app',
      'backup',
      'blocks',
      'categories',
      'desktop',
      'goals',
      'habits',
      'links',
      'milestones',
      'platform',
      'projects',
      'reminders',
      'search',
      'settings',
      'tasks',
      'templates',
      'updates',
    ],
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
  await page.keyboard.press('Control+3');
  await page.getByRole('button', { name: 'Complete Prepare presentation' }).click();
  await expect(page.getByText('Task completed')).toBeVisible();
  await app.close();

  app = await launch();
  page = await app.firstWindow();
  // Shortcuts are registered once the interface has rendered.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Control+3');
  await page.getByRole('button', { name: /^Completed/ }).click();
  await expect(page.getByRole('button', { name: /^Prepare presentation/ })).toBeVisible();
  await app.close();
});

test('keeps goals, projects and milestone progress across a restart', async () => {
  let app = await launch();
  let page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  type Bridge = {
    projects: { create: (input: unknown) => Promise<{ ok: boolean; data: { id: string } }> };
    milestones: {
      create: (projectId: string, input: unknown) => Promise<unknown>;
    };
  };
  const projectId = await page.evaluate(async () => {
    const api = (globalThis as unknown as { ascend: Bridge }).ascend;
    const project = await api.projects.create({
      title: 'Launch plan',
      description: '',
      goalId: null,
      priority: 'medium',
      startDate: null,
      dueDate: null,
      weighted: false,
      notes: '',
      links: [],
    });
    for (const title of ['Draft', 'Review']) {
      await api.milestones.create(project.data.id, {
        title,
        description: '',
        instructions: '',
        priority: 'medium',
        dueDate: null,
        weight: 1,
        notes: '',
        checklist: [],
        dependsOn: [],
        links: [],
      });
    }
    return project.ok ? project.data.id : null;
  });
  expect(projectId).toBeTruthy();
  await app.close();

  app = await launch();
  page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Control+5');
  await page.getByRole('button', { name: /^Open project Launch plan, 0 percent/ }).click();
  await page.getByRole('button', { name: 'Mark complete' }).first().click();
  await expect(page.getByRole('progressbar', { name: 'Project progress' })).toHaveAttribute(
    'aria-valuenow',
    '50',
  );
  await app.close();

  app = await launch();
  page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Control+5');
  await expect(
    page.getByRole('button', { name: /^Open project Launch plan, 50 percent/ }),
  ).toBeVisible();
  await app.close();
});

test('keeps habits and check-ins across a restart', async () => {
  let app = await launch();
  let page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const date = await page.evaluate(async () => {
    type Result<T> = { ok: boolean; data: T };
    const api = (
      globalThis as unknown as {
        ascend: {
          habits: {
            create: (input: unknown) => Promise<Result<{ id: string }>>;
            checkIn: (input: unknown) => Promise<Result<null>>;
          };
        };
      }
    ).ascend;
    const pad = (value: number) => String(value).padStart(2, '0');
    const key = (offset: number) => {
      const day = new Date();
      day.setDate(day.getDate() + offset);
      return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
    };
    const habit = await api.habits.create({
      name: 'Evening walk',
      description: '',
      kind: 'daily',
      weekdays: [],
      intervalDays: null,
      weeklyTarget: null,
      startDate: key(-2),
      endDate: null,
    });
    for (const offset of [-2, -1]) {
      await api.habits.checkIn({
        habitId: habit.data.id,
        date: key(offset),
        status: 'done',
        note: '',
      });
    }
    return key(0);
  });
  expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await app.close();

  app = await launch();
  page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'My Habits' })
    .click();
  await expect(page.getByText(/Streak 2 days/)).toBeVisible();
  await page.getByRole('button', { name: 'Mark Evening walk done for today' }).click();
  await expect(page.getByText(/Streak 3 days/)).toBeVisible();
  await app.close();

  app = await launch();
  page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'My Habits' })
    .click();
  await expect(page.getByText(/Streak 3 days/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Undo today’s check-in for Evening walk' }),
  ).toBeVisible();
  await app.close();
});

test('reports real records on the analytics page and after a restart', async () => {
  let app = await launch();
  let page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // The profile is shared with earlier tests, so compare with what was already there.
  const before = await page.evaluate(async () => {
    type Result<T> = { ok: boolean; data: T };
    const api = (
      globalThis as unknown as {
        ascend: {
          analytics: {
            report: (
              range: unknown,
            ) => Promise<
              Result<{ totals: { completed: number }; outstanding: { overdue: number } }>
            >;
          };
          tasks: {
            create: (input: unknown) => Promise<Result<{ id: string }>>;
            setStatus: (id: string, status: string) => Promise<Result<unknown>>;
          };
        };
      }
    ).ascend;
    const input = (title: string, dueDate: string | null) => ({
      title,
      description: '',
      categoryId: null,
      projectId: null,
      priority: 'medium',
      status: 'pending',
      startDate: null,
      dueDate,
      dueTime: null,
      recurrence: null,
      subtasks: [],
    });
    const pad = (value: number) => String(value).padStart(2, '0');
    const now = new Date();
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const first = await api.analytics.report({ from: null, to: today });
    const finished = await api.tasks.create(input('Analytics finished', null));
    await api.tasks.setStatus(finished.data.id, 'completed');
    await api.tasks.create(input('Analytics overdue', '2000-01-01'));
    return { completed: first.data.totals.completed, overdue: first.data.outstanding.overdue };
  });
  await app.close();

  for (let launchNumber = 0; launchNumber < 2; launchNumber += 1) {
    app = await launch();
    page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('button', { name: 'Analytics' })
      .click();
    const range = page.getByRole('region', { name: 'In the selected range' });
    await expect(
      range.getByText('Tasks completed').locator('xpath=following-sibling::dd'),
    ).toHaveText(String(before.completed + 1));
    const now = page.getByRole('region', { name: 'Right now' });
    await expect(now.getByText('Overdue').locator('xpath=following-sibling::dd')).toHaveText(
      String(before.overdue + 1),
    );
    // Recharts draws real SVG in the packaged renderer.
    await expect(page.locator('.recharts-surface').first()).toBeVisible();
    await page.getByRole('radio', { name: 'All time' }).click();
    await expect(
      range.getByText('Tasks completed').locator('xpath=following-sibling::dd'),
    ).toHaveText(String(before.completed + 1));
    expect(errors).toEqual([]);
    await app.close();
  }
});

test('restores a backup at the next start and remembers the window position', async () => {
  let app = await launch();
  let page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const titles = () =>
    page.evaluate(async () => {
      const api = (
        globalThis as unknown as {
          ascend: {
            tasks: { list: () => Promise<{ data: { tasks: { title: string }[] } }> };
          };
        }
      ).ascend;
      return (await api.tasks.list()).data.tasks.map((task) => task.title);
    });
  const create = (title: string) =>
    page.evaluate(async (name) => {
      const api = (
        globalThis as unknown as {
          ascend: { tasks: { create: (input: unknown) => Promise<unknown> } };
        }
      ).ascend;
      await api.tasks.create({
        title: name,
        description: '',
        categoryId: null,
        projectId: null,
        priority: 'medium',
        status: 'pending',
        startDate: null,
        dueDate: null,
        dueTime: null,
        recurrence: null,
        subtasks: [],
      });
    }, title);

  await create('Before the backup');
  const backup = await page.evaluate(async () => {
    const api = (
      globalThis as unknown as {
        ascend: { backup: { create: () => Promise<{ ok: boolean; data: { name: string } }> } };
      }
    ).ascend;
    return api.backup.create();
  });
  expect(backup.ok).toBe(true);
  await create('After the backup');
  expect(await titles()).toEqual(expect.arrayContaining(['Before the backup', 'After the backup']));

  const health = await page.evaluate(async () => {
    const api = (
      globalThis as unknown as {
        ascend: { backup: { checkIntegrity: () => Promise<{ data: { ok: boolean } }> } };
      }
    ).ascend;
    return (await api.backup.checkIntegrity()).data.ok;
  });
  expect(health).toBe(true);

  // Move and resize the window, then wait for the position to be saved.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.setBounds({ x: 60, y: 50, width: 1000, height: 700 }),
  );
  await page.waitForTimeout(900);
  await app.close();

  // Stage the backup exactly as the app does, then start again.
  const file = readdirSync(join(userData, 'backups')).find((name) =>
    name.startsWith('ascend-backup-'),
  );
  expect(file).toBeTruthy();
  copyFileSync(join(userData, 'backups', file!), join(userData, 'restore-pending.db'));

  app = await launch();
  page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const restored = await titles();
  expect(restored).toContain('Before the backup');
  expect(restored).not.toContain('After the backup');
  expect(readdirSync(userData)).not.toContain('restore-pending.db');

  const bounds = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.getBounds(),
  );
  expect(bounds).toMatchObject({ width: 1000, height: 700 });
  await app.close();
});

test('shows a real Backup & Restore page', async () => {
  const app = await launch();
  const page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Backup & Restore' })
    .click();
  await expect(page.getByRole('list', { name: 'Backups' })).toBeVisible();
  await page.getByRole('button', { name: /Create backup/ }).click();
  await expect(
    page.getByRole('list', { name: 'Backups' }).getByRole('listitem').first(),
  ).toBeVisible();
  await page.getByRole('button', { name: /Check integrity now/ }).click();
  await expect(page.getByText(/No problems found/)).toBeVisible();
  await app.close();
});

test('fires a reminder from the background after the window is closed', async () => {
  test.setTimeout(240_000);
  const app = await launch();
  const page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  type Bridge = {
    settings: { update: (patch: unknown) => Promise<unknown> };
    tasks: { create: (input: unknown) => Promise<unknown> };
    reminders: {
      snapshot: () => Promise<{
        ok: boolean;
        data: { history: { event: string; taskTitle: string }[] };
      }>;
    };
  };

  // Keep running in the tray instead of quitting, then schedule a reminder about a minute away.
  await page.evaluate(async () => {
    const api = (globalThis as unknown as { ascend: Bridge }).ascend;
    await api.settings.update({ backgroundMode: 'tray' });
    const at = new Date(Date.now() + 70_000);
    const pad = (value: number) => String(value).padStart(2, '0');
    await api.tasks.create({
      title: 'Background reminder',
      description: '',
      categoryId: null,
      projectId: null,
      priority: 'medium',
      status: 'pending',
      startDate: null,
      dueDate: null,
      dueTime: null,
      recurrence: null,
      subtasks: [],
      reminders: [
        {
          kind: 'custom',
          date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
          time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
        },
      ],
    });
  });

  // Closing the window hides it; the process and its scheduler keep running.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible()))
    .toBe(false);

  // The notification may be shown or, where the system has none, recorded as not shown.
  // Either way the main process handled it with no window open.
  await expect
    .poll(
      async () => {
        const result = await page.evaluate(() =>
          (globalThis as unknown as { ascend: Bridge }).ascend.reminders.snapshot(),
        );
        return result.data.history.filter((entry) => entry.taskTitle === 'Background reminder');
      },
      { timeout: 180_000, intervals: [2_000] },
    )
    .not.toHaveLength(0);
  const result = await page.evaluate(() =>
    (globalThis as unknown as { ascend: Bridge }).ascend.reminders.snapshot(),
  );
  expect(['delivered', 'unavailable']).toContain(
    result.data.history.find((entry) => entry.taskTitle === 'Background reminder')?.event,
  );
  await app.evaluate(({ app: electronApp }) => electronApp.exit(0));
});

test('searches real records from the palette and repeats on chosen weekdays', async () => {
  const app = await launch();
  const page = await app.firstWindow();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.keyboard.press('Control+n');
  const editor = page.getByRole('dialog', { name: 'New task' });
  await editor.getByLabel('Title').fill('Quarterly tax filing');
  await editor.getByLabel('Due date').fill('2031-01-06');
  await editor.getByLabel('Repeat').selectOption('weekly');
  await editor.getByRole('button', { name: 'Monday' }).click();
  await editor.getByRole('button', { name: 'Thursday' }).click();
  await expect(editor.getByText(/Every week on Mon, Thu/)).toBeVisible();
  await page.keyboard.press('Control+Enter');
  await expect(editor).toBeHidden();

  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('tax');
  const option = page.getByRole('option', { name: /Quarterly tax filing/ });
  await expect(option).toBeVisible();
  await page.keyboard.press('Enter');
  const reopened = page.getByRole('dialog', { name: 'Edit task' });
  await expect(reopened.getByLabel('Title')).toHaveValue('Quarterly tax filing');
  await expect(reopened.getByRole('button', { name: 'Thursday' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await app.close();
});

test('works across every module and never touches the network', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'ascend-journey-'));
  const netlog = join(folder, 'net.json');
  const env = { ...process.env, ASCEND_USER_DATA: folder } as Record<string, string>;
  delete env['ASCEND_DEV_SERVER_URL'];
  const sandbox = process.platform === 'linux' && process.getuid?.() === 0 ? ['--no-sandbox'] : [];
  const app = await electron.launch({
    args: [...sandbox, `--log-net-log=${netlog}`, resolve('.')],
    env,
  });
  try {
    const page = await app.firstWindow();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    type Api = Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>>;
    await page.evaluate(async () => {
      const api = (globalThis as unknown as { ascend: Api }).ascend;
      const now = new Date();
      const pad = (value: number) => String(value).padStart(2, '0');
      const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const project = (await api['projects']!['create']!({
        title: 'Journey project',
        description: '',
        goalId: null,
        priority: 'high',
        startDate: today,
        dueDate: null,
        weighted: false,
        notes: '',
        links: [],
      })) as { data: { id: string } };
      await api['milestones']!['create']!(project.data.id, {
        title: 'Journey milestone',
        description: '',
        instructions: '',
        priority: 'medium',
        dueDate: today,
        weight: 1,
        notes: '',
        checklist: [{ title: 'First step', done: false }],
        dependsOn: [],
        links: [],
      });
      const created = (await api['tasks']!['create']!({
        title: 'Journey task',
        description: '',
        categoryId: null,
        projectId: project.data.id,
        priority: 'high',
        status: 'pending',
        startDate: null,
        dueDate: today,
        dueTime: '23:30',
        recurrence: null,
        subtasks: [],
        reminders: [{ kind: 'offset', offsetMinutes: 5 }],
      })) as { ok: boolean; error?: { message: string } };
      if (!created.ok) throw new Error(created.error?.message);
      await api['habits']!['create']!({
        name: 'Journey habit',
        description: '',
        kind: 'daily',
        weekdays: [],
        intervalDays: null,
        weeklyTarget: null,
        startDate: today,
        endDate: null,
      });
    });

    // The window reads the database when it opens, so reload it to pick up what was just written.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Every page opens and shows its own heading without errors.
    const pages = [
      ['Control+1', 'Today'],
      ['Control+2', 'Overview'],
      ['Control+3', 'My Tasks'],
      ['Control+4', 'Calendar'],
      ['Control+5', 'Goals & Projects'],
      ['Control+6', 'My Habits'],
      ['Control+7', 'Reminders'],
      ['Control+8', 'Analytics'],
      ['Control+9', 'Weekly Review'],
      ['Control+,', 'Settings'],
    ] as const;
    for (const [keys, name] of pages) {
      await page.keyboard.press(keys);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
    }
    // A development copy cannot update itself, says so, and offers no way to try.
    await page.keyboard.press('Control+,');
    await expect(page.getByText(/Updates work in the installed Windows app/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Check for updates' })).toHaveCount(0);
    for (const name of ['Backup & Restore', 'About ASCEND']) {
      await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name }).click();
      await expect(page.getByRole('main')).toBeVisible();
    }

    // The same records show up in the calendar, the project and the search.
    await page.keyboard.press('Control+4');
    // The week view lists every item of a busy day; the month view folds extras into "+ more".
    await page.getByRole('radio', { name: 'Week' }).click();
    await expect(page.getByRole('button', { name: /^Journey task\. Deadline/ })).toBeVisible();
    await expect(
      page.getByRole('button', { name: /^Journey milestone\. Milestone/ }),
    ).toBeVisible();
    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog', { name: 'Search ASCEND' });
    await palette.getByRole('combobox').fill('journey');
    for (const label of ['Journey task', 'Journey project', 'Journey milestone', 'Journey habit']) {
      await expect(palette.getByRole('option', { name: new RegExp(`^${label}`) })).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+5');
    await expect(page.getByRole('button', { name: /^Open project Journey project/ })).toBeVisible();

    expect(problems).toEqual([]);
  } finally {
    await app.close();
  }

  // Nothing in the whole session left the machine.
  const log = readFileSync(netlog, 'utf8');
  const external = [...new Set(log.match(/https?:\/\/[^"\\\s]+/g) ?? [])].filter(
    (url) => !/^https?:\/\/(127\.0\.0\.1|localhost)/.test(url),
  );
  expect(external).toEqual([]);
  rmSync(folder, { recursive: true, force: true });
});
