import { create } from 'zustand';
import { DEFAULT_FILTERS, type TaskFilters } from '../features/tasks/filters';

/** Values a new task starts with, for example the day it was added from on the calendar. */
export interface EditorPreset {
  dueDate?: string;
  projectId?: string;
}

interface TaskViewState {
  filters: TaskFilters;
  /** `null` is closed; `{ taskId: null }` is a new task. */
  editor: { taskId: string | null; preset: EditorPreset } | null;
  setFilters: (patch: Partial<TaskFilters>) => void;
  clearFilters: () => void;
  openEditor: (taskId: string | null, preset?: EditorPreset) => void;
  closeEditor: () => void;
}

export const useTaskView = create<TaskViewState>((set) => ({
  filters: { ...DEFAULT_FILTERS },
  editor: null,
  setFilters: (patch) => set((state) => ({ filters: { ...state.filters, ...patch } })),
  clearFilters: () =>
    set((state) => ({
      filters: { ...DEFAULT_FILTERS, view: state.filters.view, sort: state.filters.sort },
    })),
  openEditor: (taskId, preset = {}) => set({ editor: { taskId, preset } }),
  closeEditor: () => set({ editor: null }),
}));
