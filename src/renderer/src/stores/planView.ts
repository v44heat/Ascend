import { create } from 'zustand';

/** What the "Plan time" dialog starts with. */
export interface PlanPreset {
  date?: string;
  start?: string;
}

interface PlanViewState {
  /** `null` is closed. */
  dialog: { taskId: string; preset: PlanPreset } | null;
  open: (taskId: string, preset?: PlanPreset) => void;
  close: () => void;
}

export const usePlanView = create<PlanViewState>((set) => ({
  dialog: null,
  open: (taskId, preset = {}) => set({ dialog: { taskId, preset } }),
  close: () => set({ dialog: null }),
}));
