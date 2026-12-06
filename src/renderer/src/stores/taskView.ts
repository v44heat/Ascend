import { create } from 'zustand';
import { DEFAULT_FILTERS, type TaskFilters } from '../features/tasks/filters';

interface TaskViewState {
  filters: TaskFilters;
  /** `null` is closed; `{ taskId: null }` is a new task. */
  editor: { taskId: string | null } | null;
  setFilters: (patch: Partial<TaskFilters>) => void;
  clearFilters: () => void;
  openEditor: (taskId: string | null) => void;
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
  openEditor: (taskId) => set({ editor: { taskId } }),
  closeEditor: () => set({ editor: null }),
}));
