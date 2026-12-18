// Simulates install, upgrade, uninstall and reinstall with the packaged Linux build and one data profile,
// then upgrades an older database. Run after "npx electron-builder --linux dir":
//   xvfb-run -a node scripts/verify-lifecycle.mjs <work-folder> <older-ascend.db>
// The Windows installer itself is verified by hand (docs/RELEASE.md).
import { createRequire } from 'node:module';
import { cpSync, rmSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { _electron } = require('@playwright/test');
const Database = require('better-sqlite3');
const SRC = new URL('../release/linux-unpacked', import.meta.url).pathname;
const root = process.argv[2];
rmSync(root, { recursive: true, force: true });
mkdirSync(root, { recursive: true });
const data = `${root}/config`; // XDG_CONFIG_HOME: the packaged app stores data in <config>/ASCEND
const dbPath = `${data}/ASCEND/ascend.db`;
const install = (name) => {
  cpSync(SRC, `${root}/${name}`, { recursive: true });
  return `${root}/${name}/ascend`;
};
const read = () => {
  const db = new Database(dbPath, { readonly: true });
  const out = {
    version: db.pragma('user_version', { simple: true }),
    tasks: db
      .prepare('select title from tasks order by id')
      .all()
      .map((r) => r.title),
  };
  db.close();
  return out;
};
const errors = [];
async function run(exe, title) {
  const app = await _electron.launch({
    executablePath: exe,
    args: ['--no-sandbox'],
    env: { ...process.env, XDG_CONFIG_HOME: data },
  });
  const page = await app.firstWindow();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.getByRole('heading', { level: 1 }).waitFor();
  if (title) {
    await page.keyboard.press('Control+n');
    await page.getByRole('dialog').getByLabel('Title').fill(title);
    await page.keyboard.press('Control+Enter');
    await page.getByText('Task added').waitFor();
    await page.waitForTimeout(1500);
  }
  await app.close();
}
const results = [];
const ok = (name, cond, detail) => {
  results.push([cond ? 'PASS' : 'FAIL', name, detail ?? '']);
};

// 1. Clean installation: first start creates the data folder and database.
let exe = install('install-a');
ok('data folder absent before first start', !existsSync(data));
await run(exe, 'First task');
ok('clean install creates database at schema 6', read().version === 6, JSON.stringify(read()));
// 2. Upgrade: the program files are replaced, data untouched.
rmSync(`${root}/install-a`, { recursive: true });
exe = install('install-a');
await run(exe, 'Task after upgrade');
ok(
  'upgrade in place keeps earlier data',
  [...read().tasks].sort().join() === 'First task,Task after upgrade',
  read().tasks.join(),
);
// 3. Uninstall: the install folder disappears, the data stays.
rmSync(`${root}/install-a`, { recursive: true });
ok('uninstall removes the program folder', !existsSync(`${root}/install-a`));
ok('uninstall leaves the data folder and database', existsSync(dbPath));
// 4. Reinstall in a different folder picks the data up.
exe = install('somewhere else');
await run(exe, 'Task after reinstall');
ok('reinstall in another folder sees all data', read().tasks.length === 3, read().tasks.join());
// 5. Upgrade from an old (schema 4) profile.
const old = `${root}/old-config`;
mkdirSync(`${old}/ASCEND`, { recursive: true });
cpSync(process.argv[3], `${old}/ASCEND/ascend.db`);
const before = (() => {
  const db = new Database(`${old}/ASCEND/ascend.db`, { readonly: true });
  const r = [
    db.pragma('user_version', { simple: true }),
    db.prepare('select count(*) c from tasks').get().c,
  ];
  db.close();
  return r;
})();
{
  const app = await _electron.launch({
    executablePath: exe,
    args: ['--no-sandbox'],
    env: { ...process.env, XDG_CONFIG_HOME: old },
  });
  const page = await app.firstWindow();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.getByRole('heading', { level: 1 }).waitFor();
  await app.close();
}
const after = (() => {
  const db = new Database(`${old}/ASCEND/ascend.db`, { readonly: true });
  const r = [
    db.pragma('user_version', { simple: true }),
    db.prepare('select count(*) c from tasks').get().c,
  ];
  db.close();
  return r;
})();
ok(
  `old profile v${before[0]} (${before[1]} tasks) migrates to v${after[0]} with data intact`,
  after[0] === 6 && after[1] === before[1],
);
ok(
  'a copy of the old database was kept',
  existsSync(`${old}/ASCEND/ascend.db.before-v6`),
  readdirSync(`${old}/ASCEND`)
    .filter((f) => f.startsWith('ascend.db'))
    .join(' '),
);
ok('no console errors', errors.length === 0, JSON.stringify(errors));
for (const r of results) console.log(r.join(' | '));
process.exit(results.some((r) => r[0] === 'FAIL') ? 1 : 0);
