import { create } from 'zustand';
import { toDateKey } from '../../../shared/dates';
import { shiftAnchor, type CalendarView } from '../features/calendar/events';

export type CalendarLayer = 'deadline' | 'block' | 'reminder' | 'milestone' | 'habit';

interface CalendarState {
  view: CalendarView;
  /** Any day inside the period being shown. */
  anchor: string;
  layers: Record<CalendarLayer, boolean>;
  /** The task whose deadline was just moved, highlighted briefly. */
  moved: string | null;
  flash: (taskId: string) => void;
  setView: (view: CalendarView) => void;
  show: (day: string, view?: CalendarView) => void;
  shift: (direction: 1 | -1) => void;
  today: () => void;
  toggleLayer: (layer: CalendarLayer) => void;
}

/** Which part of the calendar is on screen. The events themselves come from the tasks. */
export const useCalendar = create<CalendarState>((set, get) => ({
  view: 'month',
  anchor: toDateKey(new Date()),
  layers: { deadline: true, block: true, reminder: true, milestone: true, habit: true },
  moved: null,
  flash: (taskId) => {
    set({ moved: taskId });
    window.setTimeout(() => {
      if (get().moved === taskId) set({ moved: null });
    }, 1600);
  },
  setView: (view) => set({ view }),
  show: (day, view) => set((state) => ({ anchor: day, view: view ?? state.view })),
  shift: (direction) =>
    set((state) => ({ anchor: shiftAnchor(state.view, state.anchor, direction) })),
  today: () => set({ anchor: toDateKey(new Date()) }),
  toggleLayer: (layer) =>
    set((state) => ({ layers: { ...state.layers, [layer]: !state.layers[layer] } })),
}));
