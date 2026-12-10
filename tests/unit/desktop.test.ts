import { describe, expect, it } from 'vitest';
import { QuickAddShortcutController, type ShortcutRegistry } from '../../src/main/shortcut';
import { fitWindowState } from '../../src/main/window-state';
import { DEFAULT_SETTINGS, settingsSchema } from '../../src/shared/settings';

class FakeRegistry implements ShortcutRegistry {
  held = new Map<string, () => void>();
  taken = new Set<string>();
  register(accelerator: string, callback: () => void) {
    if (this.taken.has(accelerator)) return false;
    this.held.set(accelerator, callback);
    return true;
  }
  unregister(accelerator: string) {
    this.held.delete(accelerator);
  }
  isRegistered(accelerator: string) {
    return this.held.has(accelerator);
  }
}

describe('quick-add shortcut', () => {
  it('registers, fires and unregisters', () => {
    const registry = new FakeRegistry();
    let pressed = 0;
    const controller = new QuickAddShortcutController(registry, () => (pressed += 1));
    controller.apply(true, 'Ctrl+Alt+A');
    expect(controller.status).toEqual({ shortcut: 'Ctrl+Alt+A', blocked: false });
    registry.held.get('Ctrl+Alt+A')?.();
    expect(pressed).toBe(1);
    controller.apply(false, 'Ctrl+Alt+A');
    expect(registry.held.size).toBe(0);
    expect(controller.status).toEqual({ shortcut: null, blocked: false });
  });

  it('moves to a new key combination without leaving the old one registered', () => {
    const registry = new FakeRegistry();
    const controller = new QuickAddShortcutController(registry, () => undefined);
    controller.apply(true, 'Ctrl+Alt+A');
    controller.apply(true, 'Ctrl+Alt+N');
    expect([...registry.held.keys()]).toEqual(['Ctrl+Alt+N']);
  });

  it('reports a combination that another program already uses', () => {
    const registry = new FakeRegistry();
    registry.taken.add('Ctrl+Alt+A');
    const controller = new QuickAddShortcutController(registry, () => undefined);
    controller.apply(true, 'Ctrl+Alt+A');
    expect(controller.status).toEqual({ shortcut: null, blocked: true });
    controller.apply(true, 'Ctrl+Alt+N');
    expect(controller.status).toEqual({ shortcut: 'Ctrl+Alt+N', blocked: false });
  });

  it('is not blocked when switched off', () => {
    const registry = new FakeRegistry();
    registry.taken.add('Ctrl+Alt+A');
    const controller = new QuickAddShortcutController(registry, () => undefined);
    controller.apply(false, 'Ctrl+Alt+A');
    expect(controller.status.blocked).toBe(false);
  });
});

describe('remembered window position', () => {
  const screens = [{ x: 0, y: 0, width: 1920, height: 1040 }];
  const minimum = { width: 940, height: 620 };
  const saved = { x: 100, y: 80, width: 1280, height: 820, maximized: false };

  it('keeps a position that is on screen', () => {
    expect(fitWindowState(saved, screens, minimum)).toEqual(saved);
  });

  it('forgets a position on a monitor that is no longer connected', () => {
    expect(fitWindowState({ ...saved, x: 2500 }, screens, minimum)).toBeNull();
  });

  it('keeps a position on a second monitor while it is connected', () => {
    const two = [...screens, { x: 1920, y: 0, width: 1920, height: 1040 }];
    expect(fitWindowState({ ...saved, x: 2500 }, two, minimum)?.x).toBe(2500);
  });

  it('never returns a size below the minimum, and ignores nothing saved', () => {
    expect(fitWindowState({ ...saved, width: 300, height: 300 }, screens, minimum)).toMatchObject({
      width: 940,
      height: 620,
    });
    expect(fitWindowState(null, screens, minimum)).toBeNull();
  });
});

describe('desktop settings', () => {
  it('has safe defaults', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      accentColor: 'indigo',
      notificationsEnabled: true,
      notificationDetails: true,
      minimizeToTray: false,
      rememberWindow: true,
      alwaysOnTop: false,
      quickAddShortcutEnabled: true,
      quickAddShortcut: 'Ctrl+Alt+A',
    });
  });

  it('only allows the offered shortcuts and accents', () => {
    expect(
      settingsSchema.safeParse({ ...DEFAULT_SETTINGS, quickAddShortcut: 'Ctrl+Q' }).success,
    ).toBe(false);
    expect(settingsSchema.safeParse({ ...DEFAULT_SETTINGS, accentColor: '#ff0000' }).success).toBe(
      false,
    );
  });
});
