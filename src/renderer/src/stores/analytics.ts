import { create } from 'zustand';
import { analyticsRangeSchema, type AnalyticsReport } from '../../../shared/analytics';
import { addDays, toDateKey } from '../../../shared/dates';
import { errorMessage, unwrap } from '../lib/api';

export type RangePreset = '7d' | '30d' | '90d' | 'year' | 'all' | 'custom';

interface AnalyticsState {
  preset: RangePreset;
  custom: { from: string; to: string };
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** What is wrong with the chosen range, if anything. */
  problem: string | null;
  error: string | null;
  report: AnalyticsReport | null;
  setPreset: (preset: RangePreset) => void;
  setCustom: (custom: Partial<{ from: string; to: string }>) => void;
  load: () => Promise<void>;
}

/** The request for a preset, counted back from `today`. `from: null` means the first record. */
export function requestFor(
  preset: RangePreset,
  today: string,
  custom: { from: string; to: string },
): { from: string | null; to: string } {
  switch (preset) {
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
    case '90d':
      return { from: addDays(today, -89), to: today };
    case 'year':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'all':
      return { from: null, to: today };
    case 'custom':
      return custom;
  }
}

/** Analytics are read from the main process on demand. Nothing here is stored or estimated. */
export const useAnalytics = create<AnalyticsState>((set, get) => {
  let ticket = 0;
  const today = () => toDateKey(new Date());

  return {
    preset: '30d',
    custom: { from: addDays(today(), -29), to: today() },
    status: 'idle',
    problem: null,
    error: null,
    report: null,

    setPreset: (preset) => {
      set({ preset });
      void get().load();
    },
    setCustom: (custom) => {
      set({ custom: { ...get().custom, ...custom } });
      if (get().preset === 'custom') void get().load();
    },

    load: async () => {
      const { preset, custom } = get();
      const request = requestFor(preset, today(), custom);
      const parsed = analyticsRangeSchema.safeParse(request);
      if (!parsed.success) {
        set({ problem: parsed.error.issues[0]?.message ?? 'Choose a valid range.' });
        return;
      }
      const mine = ++ticket;
      set((state) => ({ problem: null, status: state.report ? state.status : 'loading' }));
      try {
        const report = await unwrap(window.ascend.analytics.report(parsed.data));
        if (mine === ticket) set({ report, status: 'ready', error: null });
      } catch (error) {
        if (mine === ticket) set({ status: 'error', error: errorMessage(error) });
      }
    },
  };
});
