import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../src/main/errors';
import { describeUpdateError, UpdateService, type UpdateDriver } from '../../src/main/updater';
import { UPDATE_MESSAGE_LIMIT, type UpdateState } from '../../src/shared/updates';

function setup(overrides: Partial<UpdateDriver> = {}, unavailableReason: string | null = null) {
  const driver: UpdateDriver = {
    check: vi.fn(async () => ({ version: '1.2.0' })),
    download: vi.fn(async (progress: (percent: number) => void) => {
      progress(12.4);
      progress(100);
    }),
    install: vi.fn(),
    ...overrides,
  };
  const states: UpdateState[] = [];
  const createDriver = vi.fn(async () => driver);
  const beforeInstall = vi.fn();
  const service = new UpdateService({
    currentVersion: '1.1.0',
    unavailableReason,
    createDriver,
    onChange: (state) => states.push(state),
    beforeInstall,
    now: () => new Date('2026-12-15T10:00:00.000Z'),
  });
  return { service, driver, states, createDriver, beforeInstall };
}

describe('starting state', () => {
  it('is idle and has loaded nothing in a copy that can update', () => {
    const { service, createDriver } = setup();
    expect(service.get()).toMatchObject({
      status: 'idle',
      currentVersion: '1.1.0',
      version: null,
      checkedAt: null,
    });
    expect(createDriver).not.toHaveBeenCalled();
  });

  it('is unavailable, with the reason, in a copy that cannot update', async () => {
    const { service, createDriver } = setup({}, 'Not the installed app.');
    expect(service.get()).toMatchObject({
      status: 'unavailable',
      message: 'Not the installed app.',
    });
    for (const action of [
      () => service.check(),
      () => service.download(),
      () => service.install(),
    ]) {
      await expect(action()).rejects.toThrow('Not the installed app.');
    }
    expect(createDriver).not.toHaveBeenCalled();
  });
});

describe('checking', () => {
  it('reports a newer version without downloading it', async () => {
    const { service, driver } = setup();
    const state = await service.check();
    expect(state).toMatchObject({
      status: 'available',
      version: '1.2.0',
      checkedAt: '2026-12-15T10:00:00.000Z',
    });
    expect(driver.download).not.toHaveBeenCalled();
    expect(driver.install).not.toHaveBeenCalled();
  });

  it('reports that the app is current when there is nothing newer', async () => {
    const { service } = setup({ check: async () => null });
    expect(await service.check()).toMatchObject({ status: 'current', version: null });
  });

  it('shows checking while it waits, and reports every change', async () => {
    const { service, states } = setup();
    await service.check();
    expect(states.map((state) => state.status)).toEqual(['checking', 'available']);
  });

  it('ignores a second check while one is running', async () => {
    let finish: (value: { version: string } | null) => void = () => {};
    const check = vi.fn(
      () => new Promise<{ version: string } | null>((resolve) => (finish = resolve)),
    );
    const { service } = setup({ check });
    const first = service.check();
    await vi.waitFor(() => expect(service.get().status).toBe('checking'));
    expect((await service.check()).status).toBe('checking');
    finish(null);
    await first;
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('turns a network failure into a plain sentence and can try again', async () => {
    const check = vi
      .fn<UpdateDriver['check']>()
      .mockRejectedValueOnce(new Error('getaddrinfo ENOTFOUND github.com'))
      .mockResolvedValueOnce(null);
    const { service } = setup({ check });
    const failed = await service.check();
    expect(failed.status).toBe('error');
    expect(failed.message).toBe(
      'Could not reach GitHub. Check your internet connection and try again.',
    );
    expect(failed.message).not.toContain('ENOTFOUND');
    expect((await service.check()).status).toBe('current');
  });

  it('retries creating the driver after it failed to load', async () => {
    const driver: UpdateDriver = {
      check: async () => null,
      download: async () => {},
      install: () => {},
    };
    const createDriver = vi
      .fn<() => Promise<UpdateDriver>>()
      .mockRejectedValueOnce(new Error('cannot load'))
      .mockResolvedValueOnce(driver);
    const service = new UpdateService({
      currentVersion: '1.1.0',
      unavailableReason: null,
      createDriver,
      onChange: () => {},
      beforeInstall: () => {},
    });
    expect((await service.check()).status).toBe('error');
    expect((await service.check()).status).toBe('current');
  });
});

describe('downloading', () => {
  it('needs a check to have found an update first', async () => {
    const { service, driver } = setup();
    await expect(service.download()).rejects.toBeInstanceOf(AppError);
    expect(driver.download).not.toHaveBeenCalled();
  });

  it('reports progress as whole numbers from 0 to 100, then becomes ready', async () => {
    const { service, states } = setup();
    await service.check();
    const state = await service.download();
    expect(state).toMatchObject({ status: 'ready', percent: 100, version: '1.2.0' });
    expect(states.filter((s) => s.status === 'downloading').map((s) => s.percent)).toEqual([
      0, 12, 100,
    ]);
  });

  it('keeps the update available when the download fails, so it can be retried', async () => {
    const download = vi
      .fn<UpdateDriver['download']>()
      .mockRejectedValueOnce(new Error('ECONNRESET'))
      .mockResolvedValueOnce(undefined);
    const { service } = setup({ download });
    await service.check();
    const failed = await service.download();
    expect(failed).toMatchObject({ status: 'available', percent: 0, version: '1.2.0' });
    expect(failed.message).toContain('Could not reach GitHub');
    expect((await service.download()).status).toBe('ready');
  });

  it('keeps a downloaded update when asked to check again', async () => {
    const { service, driver } = setup();
    await service.check();
    await service.download();
    expect((await service.check()).status).toBe('ready');
    expect(driver.check).toHaveBeenCalledTimes(1);
  });
});

describe('installing', () => {
  it('refuses unless an update was downloaded', async () => {
    const { service, driver, beforeInstall } = setup();
    await expect(service.install()).rejects.toBeInstanceOf(AppError);
    await service.check();
    await expect(service.install()).rejects.toBeInstanceOf(AppError);
    expect(driver.install).not.toHaveBeenCalled();
    expect(beforeInstall).not.toHaveBeenCalled();
  });

  it('backs up first, then installs', async () => {
    const order: string[] = [];
    const { service, driver, beforeInstall } = setup({ install: () => void order.push('install') });
    beforeInstall.mockImplementation(() => order.push('backup'));
    await service.check();
    await service.download();
    expect(await service.install()).toBeNull();
    expect(order).toEqual(['backup', 'install']);
    expect(driver.check).toHaveBeenCalledTimes(1);
  });

  it('does not install when the backup fails', async () => {
    const { service, driver, beforeInstall } = setup();
    beforeInstall.mockImplementation(() => {
      throw new Error('disk full');
    });
    await service.check();
    await service.download();
    await expect(service.install()).rejects.toThrow('could not back up your data');
    expect(driver.install).not.toHaveBeenCalled();
    expect(service.get().status).toBe('ready');
  });
});

describe('error messages', () => {
  it.each([
    ['getaddrinfo ENOTFOUND github.com', 'Could not reach GitHub'],
    ['net::ERR_INTERNET_DISCONNECTED', 'Could not reach GitHub'],
    ['Cannot find latest.yml in the latest release artifacts (404)', 'No release information'],
    ['HTTP 403 rate limit exceeded', 'limiting requests'],
    ['sha512 checksum mismatch', 'did not pass its safety check'],
    ['something unexpected with C:\\Users\\me\\secret', 'could not be completed'],
  ])('describes %j', (raw, expected) => {
    const message = describeUpdateError(new Error(raw));
    expect(message).toContain(expected);
    expect(message).not.toContain('C:\\');
    expect(message.length).toBeLessThanOrEqual(UPDATE_MESSAGE_LIMIT);
  });

  it('copes with values that are not errors', () => {
    expect(describeUpdateError('boom')).toContain('could not be completed');
    expect(describeUpdateError(undefined)).toContain('could not be completed');
  });
});
