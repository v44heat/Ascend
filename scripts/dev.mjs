import { spawn } from 'node:child_process';
import electronPath from 'electron';
import { build, createServer } from 'vite';
import { electronConfig } from '../vite.electron.ts';

const server = await createServer();
await server.listen();
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error('The Vite dev server did not report a local URL.');

let electron = null;
let restartTimer = null;
let shuttingDown = false;

function startElectron() {
  electron = spawn(electronPath, ['.'], {
    stdio: 'inherit',
    env: { ...process.env, ASCEND_DEV_SERVER_URL: url },
  });
  electron.once('exit', () => shutdown());
}

function scheduleRestart() {
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    if (!electron) return startElectron();
    electron.removeAllListeners('exit');
    electron.once('exit', startElectron);
    electron.kill();
  }, 250);
}

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  electron?.kill();
  await server.close();
  process.exit(0);
}

/** Resolves after the first successful build, then restarts Electron on every rebuild. */
async function watch(target) {
  const watcher = await build(electronConfig(target, true));
  await new Promise((resolveFirst) => {
    let first = true;
    watcher.on('event', (event) => {
      if (event.code === 'ERROR') console.error(event.error);
      if (event.code !== 'END') return;
      if (first) {
        first = false;
        resolveFirst();
      } else {
        scheduleRestart();
      }
    });
  });
}

await watch('preload');
await watch('main');
startElectron();

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
