import { create } from 'zustand';
import { type UpdateState } from '../../../shared/updates';
import { errorMessage, unwrap } from '../lib/api';
import { useToasts } from './toasts';

interface UpdatesStore {
  state: UpdateState | null;
  /** True while a request to the main process is in flight, so buttons cannot be pressed twice. */
  busy: boolean;
  load: () => Promise<void>;
  apply: (state: UpdateState) => void;
  check: () => Promise<void>;
  download: () => Promise<void>;
  install: () => Promise<void>;
}

/** A copy of the update state the main process keeps. The main process does all the work. */
export const useUpdates = create<UpdatesStore>((set, get) => {
  const run = async (request: () => Promise<UpdateState | null>, failureTitle: string) => {
    if (get().busy) return;
    set({ busy: true });
    try {
      const next = await request();
      if (next) set({ state: next });
    } catch (error) {
      useToasts
        .getState()
        .push({ tone: 'error', title: failureTitle, detail: errorMessage(error) });
    } finally {
      set({ busy: false });
    }
  };

  return {
    state: null,
    busy: false,
    load: async () => {
      try {
        set({ state: await unwrap(window.ascend.updates.status()) });
      } catch {
        set({ state: null });
      }
    },
    apply: (state) => set({ state }),
    check: () => run(() => unwrap(window.ascend.updates.check()), 'Could not check for updates'),
    download: () =>
      run(() => unwrap(window.ascend.updates.download()), 'Could not download the update'),
    install: () =>
      run(async () => {
        await unwrap(window.ascend.updates.install());
        return null;
      }, 'Could not install the update'),
  };
});
