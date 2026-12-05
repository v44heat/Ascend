// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/renderer/src/App';
import { useNavigation } from '../../src/renderer/src/stores/navigation';
import { useSettings } from '../../src/renderer/src/stores/settings';
import { useToasts } from '../../src/renderer/src/stores/toasts';
import type { AscendApi } from '../../src/shared/ipc';
import { DEFAULT_SETTINGS, type Settings } from '../../src/shared/settings';

/** A stand-in for the preload bridge that behaves like the main process. */
function createBridge() {
  let stored: Settings = { ...DEFAULT_SETTINGS };
  const ok = <T,>(data: T) => Promise.resolve({ ok: true as const, data });
  return {
    platform: 'win32',
    settings: {
      get: vi.fn(() => ok(stored)),
      update: vi.fn<AscendApi['settings']['update']>((patch) =>
        ok((stored = { ...stored, ...patch } as Settings)),
      ),
      reset: vi.fn(() => ok((stored = { ...DEFAULT_SETTINGS }))),
    },
    app: {
      getInfo: vi.fn(() =>
        ok({
          name: 'ASCEND',
          version: '9.9.9',
          electronVersion: '1',
          chromeVersion: '2',
          nodeVersion: '3',
          platform: 'win32',
          arch: 'x64',
          dataDirectory: 'C:\\data',
          isPackaged: false,
        }),
      ),
    },
  } satisfies AscendApi;
}

let bridge: ReturnType<typeof createBridge>;

beforeEach(() => {
  bridge = createBridge();
  window.ascend = bridge;
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  useSettings.setState({ status: 'loading', settings: { ...DEFAULT_SETTINGS }, error: null });
  useNavigation.setState({ page: 'overview' });
  useToasts.setState({ toasts: [] });
});
afterEach(cleanup);

async function start() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('navigation', { name: 'Main' });
  return user;
}

const title = () => screen.getByRole('heading', { level: 1 });

describe('ASCEND shell', () => {
  it('navigates with the sidebar and keyboard shortcuts', async () => {
    const user = await start();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    await user.click(within(nav).getByRole('button', { name: 'My Tasks' }));
    expect(title()).toHaveTextContent('My Tasks');
    await user.keyboard('{Control>}3{/Control}');
    expect(title()).toHaveTextContent('Calendar');
    await user.keyboard('{Control>},{/Control}');
    expect(title()).toHaveTextContent('Settings');
  });

  it('collapses the sidebar and saves the choice', async () => {
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(bridge.settings.update).toHaveBeenCalledWith({ sidebarCollapsed: true });
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
  });

  it('switches theme from Settings', async () => {
    const user = await start();
    expect(document.documentElement).toHaveClass('dark');
    await user.keyboard('{Control>},{/Control}');
    await user.click(screen.getByRole('radio', { name: 'Light' }));
    expect(document.documentElement).not.toHaveClass('dark');
    expect(bridge.settings.update).toHaveBeenCalledWith({ theme: 'light' });
  });

  it('rolls back and reports a setting that could not be saved', async () => {
    bridge.settings.update.mockResolvedValueOnce({
      ok: false,
      error: { code: 'INTERNAL', message: 'Disk full' },
    });
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Disk full');
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
  });

  it('searches and opens a page from the keyboard', async () => {
    const user = await start();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(screen.getByRole('combobox'), 'analytics{Enter}');
    expect(title()).toHaveTextContent('Analytics');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks before restoring defaults, with Cancel focused', async () => {
    const user = await start();
    await user.keyboard('{Control>},{/Control}');
    await user.click(screen.getByRole('button', { name: 'Restore defaults' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(bridge.settings.reset).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Restore defaults' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Restore defaults' }),
    );
    expect(await screen.findByText('Default preferences restored')).toBeInTheDocument();
    expect(bridge.settings.reset).toHaveBeenCalledOnce();
  });

  it('opens a module from quick add', async () => {
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'Quick add' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Habit/ }));
    expect(title()).toHaveTextContent('My Habits');
  });

  it('shows real application details on About', async () => {
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'About ASCEND' }));
    expect(await screen.findByText('9.9.9')).toBeInTheDocument();
  });

  it('offers a retry when preferences cannot be loaded', async () => {
    bridge.settings.get.mockRejectedValueOnce(new Error('Bridge unavailable'));
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Bridge unavailable');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });
});
