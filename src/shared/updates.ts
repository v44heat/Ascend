/** Where an update check stands. The window only ever receives this summary, never the update itself. */
export const UPDATE_STATUSES = [
  /** This copy cannot update itself: a development run, or not the installed Windows program. */
  'unavailable',
  'idle',
  'checking',
  /** The latest release is not newer than this copy. */
  'current',
  /** A newer release exists. Nothing is downloaded until the person asks. */
  'available',
  'downloading',
  /** Downloaded and checked. It is installed only when the person chooses to restart. */
  'ready',
  'error',
] as const;
export type UpdateStatus = (typeof UPDATE_STATUSES)[number];

export interface UpdateState {
  status: UpdateStatus;
  /** The version running now. */
  currentVersion: string;
  /** The newer version, once one is known. */
  version: string | null;
  /** Download progress, 0 to 100. Only meaningful while downloading. */
  percent: number;
  /** When the last successful check finished (ISO time), or null if none has this session. */
  checkedAt: string | null;
  /** Why updating is unavailable, or what went wrong. Written for the person to read. */
  message: string | null;
}

/** The longest message kept from a failed check, so an odd error cannot flood the window. */
export const UPDATE_MESSAGE_LIMIT = 240;

/** Statuses in which a newer version is known and the sidebar should say so. */
export const hasPendingUpdate = (status: UpdateStatus) =>
  status === 'available' || status === 'downloading' || status === 'ready';
