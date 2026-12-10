import type { QuickAddShortcut } from '../shared/settings';

/** The part of Electron's globalShortcut that is used. Injected so tests never touch Windows. */
export interface ShortcutRegistry {
  register(accelerator: string, callback: () => void): boolean;
  unregister(accelerator: string): void;
  isRegistered(accelerator: string): boolean;
}

/**
 * Owns the one system-wide shortcut. Another program may already hold the key combination, in
 * which case registering fails and the controller reports it as blocked rather than pretending.
 */
export class QuickAddShortcutController {
  private active: string | null = null;
  private blocked = false;

  constructor(
    private readonly registry: ShortcutRegistry,
    private readonly onPressed: () => void,
  ) {}

  apply(enabled: boolean, accelerator: QuickAddShortcut) {
    if (this.active && (!enabled || this.active !== accelerator)) {
      this.registry.unregister(this.active);
      this.active = null;
    }
    this.blocked = false;
    if (!enabled || this.active) return;
    let registered = false;
    try {
      registered = this.registry.register(accelerator, this.onPressed);
    } catch (error) {
      console.error('The global shortcut could not be registered.', error);
    }
    if (registered) this.active = accelerator;
    else this.blocked = true;
  }

  get status() {
    return { shortcut: this.active, blocked: this.blocked };
  }

  dispose() {
    if (this.active) this.registry.unregister(this.active);
    this.active = null;
  }
}
