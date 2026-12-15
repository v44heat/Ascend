import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in for electron-updater, so the safety settings and the wiring can be checked without a network.
class FakeUpdater extends EventEmitter {
  autoDownload = true;
  autoInstallOnAppQuit = true;
  allowPrerelease = true;
  allowDowngrade = true;
  logger: unknown = console;
  checkForUpdates = vi.fn();
  downloadUpdate = vi.fn(async () => {
    this.emit('download-progress', { percent: 41.6 });
    return [];
  });
  quitAndInstall = vi.fn();
}
const fake = new FakeUpdater();
vi.mock('electron-updater', () => ({ autoUpdater: fake }));

const { createElectronUpdateDriver } = await import('../../src/main/electron-update-driver');

beforeEach(() => {
  fake.checkForUpdates.mockReset();
  fake.downloadUpdate.mockClear();
  fake.quitAndInstall.mockClear();
  fake.removeAllListeners();
});

describe('electron update driver', () => {
  it('turns off every automatic behaviour before anything else happens', async () => {
    await createElectronUpdateDriver();
    expect(fake.autoDownload).toBe(false);
    expect(fake.autoInstallOnAppQuit).toBe(false);
    expect(fake.allowPrerelease).toBe(false);
    expect(fake.allowDowngrade).toBe(false);
    expect(fake.logger).toBeNull();
    expect(fake.checkForUpdates).not.toHaveBeenCalled();
    expect(fake.downloadUpdate).not.toHaveBeenCalled();
    expect(fake.quitAndInstall).not.toHaveBeenCalled();
  });

  it('reports a newer version, and nothing when the app is current', async () => {
    const driver = await createElectronUpdateDriver();
    fake.checkForUpdates.mockResolvedValueOnce({
      isUpdateAvailable: true,
      updateInfo: { version: '1.2.0' },
    });
    expect(await driver.check()).toEqual({ version: '1.2.0' });
    fake.checkForUpdates.mockResolvedValueOnce({
      isUpdateAvailable: false,
      updateInfo: { version: '1.1.0' },
    });
    expect(await driver.check()).toBeNull();
    fake.checkForUpdates.mockResolvedValueOnce(null);
    expect(await driver.check()).toBeNull();
  });

  it('forwards download progress and stops listening afterwards', async () => {
    const driver = await createElectronUpdateDriver();
    const progress = vi.fn();
    await driver.download(progress);
    expect(progress).toHaveBeenCalledWith(41.6);
    expect(fake.listenerCount('download-progress')).toBe(0);
  });

  it('stops listening when the download fails', async () => {
    const driver = await createElectronUpdateDriver();
    fake.downloadUpdate.mockRejectedValueOnce(new Error('boom'));
    await expect(driver.download(vi.fn())).rejects.toThrow('boom');
    expect(fake.listenerCount('download-progress')).toBe(0);
  });

  it('installs silently and starts ASCEND again', async () => {
    const driver = await createElectronUpdateDriver();
    driver.install();
    expect(fake.quitAndInstall).toHaveBeenCalledExactlyOnceWith(true, true);
  });
});
