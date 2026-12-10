import { create } from 'zustand';
import { DEFAULT_SETTINGS, type Settings, type SettingsPatch } from '../../../shared/settings';
import { errorMessage, unwrap } from '../lib/api';
import { setDisplayFormat } from '../lib/datetime';
import { useToasts } from './toasts';

interface SettingsState {
  status: 'loading' | 'ready' | 'error';
  settings: Settings;
  error: string | null;
  load: () => Promise<void>;
  update: (patch: SettingsPatch) => Promise<boolean>;
  reset: () => Promise<boolean>;
}

/** A renderer-side cache. The main process owns the stored values. */
export const useSettings = create<SettingsState>((set, get) => {
  const reportFailure = (error: unknown) =>
    useToasts
      .getState()
      .push({ tone: 'error', title: 'Setting not saved', detail: errorMessage(error) });

  return {
    status: 'loading',
    settings: { ...DEFAULT_SETTINGS },
    error: null,

    load: async () => {
      set({ status: 'loading', error: null });
      try {
        set({ settings: await unwrap(window.ascend.settings.get()), status: 'ready' });
      } catch (error) {
        set({ status: 'error', error: errorMessage(error) });
      }
    },

    // Applies the change immediately and rolls it back if the main process cannot save it.
    update: async (patch) => {
      const previous = get().settings;
      set({ settings: { ...previous, ...patch } as Settings });
      try {
        set({ settings: await unwrap(window.ascend.settings.update(patch)) });
        return true;
      } catch (error) {
        set({ settings: previous });
        reportFailure(error);
        return false;
      }
    },

    reset: async () => {
      try {
        set({ settings: await unwrap(window.ascend.settings.reset()) });
        return true;
      } catch (error) {
        reportFailure(error);
        return false;
      }
    },
  };
});

// Date and time choices apply to every formatter at once, before React draws anything.
useSettings.subscribe((state) =>
  setDisplayFormat({ time: state.settings.timeFormat, date: state.settings.dateFormat }),
);
