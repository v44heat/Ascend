import { UPDATE_MESSAGE_LIMIT, type UpdateState } from '../shared/updates';
import { AppError } from './errors';

/** What a driver reports back. A driver wraps the real updater so tests can use a stand-in. */
export interface UpdateDriver {
  /** Asks for the latest release. Resolves to its version, or null when this copy is current. */
  check: () => Promise<{ version: string } | null>;
  download: (onProgress: (percent: number) => void) => Promise<void>;
  /** Closes ASCEND and runs the downloaded installer, then starts ASCEND again. */
  install: () => void;
}

interface Options {
  currentVersion: string;
  /** Null when updating works here, otherwise why it does not. */
  unavailableReason: string | null;
  /** The driver is created on first use, so nothing is loaded until an update is wanted. */
  createDriver: () => Promise<UpdateDriver>;
  /** Called with the new state after every change. */
  onChange: (state: UpdateState) => void;
  /** Runs just before installing, for example to make a backup. A failure here stops the install. */
  beforeInstall: () => void;
  now?: () => Date;
}

/** Turns what a failed request throws into a sentence for the person. Nothing raw is passed on. */
export function describeUpdateError(error: unknown): string {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  let message: string;
  if (
    /ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ERR_INTERNET|ERR_NETWORK|ERR_NAME|offline/i.test(
      text,
    )
  ) {
    message = 'Could not reach GitHub. Check your internet connection and try again.';
  } else if (/404|Cannot find latest|No published versions/i.test(text)) {
    message = 'No release information was found yet. Try again later.';
  } else if (/403|429|rate limit/i.test(text)) {
    message = 'GitHub is limiting requests right now. Try again in a few minutes.';
  } else if (/sha512|checksum|signature|publisher/i.test(text)) {
    message = 'The downloaded update did not pass its safety check, so it was discarded.';
  } else {
    message = 'The update could not be completed. Try again later.';
  }
  return message.slice(0, UPDATE_MESSAGE_LIMIT);
}

/**
 * Looks for, downloads and installs newer releases, one step at a time and only when asked.
 * It never installs by itself: a download waits until the person chooses to restart.
 */
export class UpdateService {
  private state: UpdateState;
  private driver: Promise<UpdateDriver> | null = null;

  constructor(private readonly options: Options) {
    this.state = {
      status: options.unavailableReason ? 'unavailable' : 'idle',
      currentVersion: options.currentVersion,
      version: null,
      percent: 0,
      checkedAt: null,
      message: options.unavailableReason,
    };
  }

  get(): UpdateState {
    return { ...this.state };
  }

  /** Looks for a newer release. Does nothing while a check or download is already running. */
  async check(): Promise<UpdateState> {
    this.requireAvailable();
    if (this.state.status === 'checking' || this.state.status === 'downloading') return this.get();
    // A downloaded update stays ready; asking again must not throw it away.
    if (this.state.status === 'ready') return this.get();
    this.set({ status: 'checking', message: null, percent: 0 });
    try {
      const driver = await this.getDriver();
      const found = await driver.check();
      const checkedAt = (this.options.now ?? (() => new Date()))().toISOString();
      this.set(
        found
          ? { status: 'available', version: found.version, checkedAt, message: null }
          : { status: 'current', version: null, checkedAt, message: null },
      );
    } catch (error) {
      this.set({ status: 'error', message: describeUpdateError(error) });
    }
    return this.get();
  }

  /** Downloads the release that the last check found. */
  async download(): Promise<UpdateState> {
    this.requireAvailable();
    if (this.state.status !== 'available') {
      throw new AppError('CONFLICT', 'Check for updates first. There is no update to download.');
    }
    this.set({ status: 'downloading', percent: 0, message: null });
    try {
      const driver = await this.getDriver();
      await driver.download((percent) => {
        if (this.state.status === 'downloading') {
          this.set({ percent: Math.max(0, Math.min(100, Math.round(percent))) });
        }
      });
      this.set({ status: 'ready', percent: 100, message: null });
    } catch (error) {
      // The release is still there, so the person can try the download again.
      this.set({ status: 'available', percent: 0, message: describeUpdateError(error) });
    }
    return this.get();
  }

  /** Backs up the data, then closes ASCEND and installs the downloaded release. */
  async install(): Promise<null> {
    this.requireAvailable();
    if (this.state.status !== 'ready') {
      throw new AppError('CONFLICT', 'No downloaded update is ready to install.');
    }
    try {
      this.options.beforeInstall();
    } catch {
      throw new AppError(
        'CONFLICT',
        'ASCEND could not back up your data first, so it did not install the update.',
      );
    }
    (await this.getDriver()).install();
    return null;
  }

  private requireAvailable() {
    if (this.options.unavailableReason) {
      throw new AppError('CONFLICT', this.options.unavailableReason);
    }
  }

  private getDriver(): Promise<UpdateDriver> {
    this.driver ??= this.options.createDriver().catch((error: unknown) => {
      this.driver = null;
      throw error;
    });
    return this.driver;
  }

  private set(change: Partial<UpdateState>) {
    this.state = { ...this.state, ...change };
    this.options.onChange(this.get());
  }
}
