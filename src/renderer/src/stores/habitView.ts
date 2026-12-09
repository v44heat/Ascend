import { create } from 'zustand';

interface HabitViewState {
  /** The habit being looked at, or `null` for the list of habits. */
  habitId: string | null;
  showArchived: boolean;
  /** Whether the new-habit form should be open. Lets Quick add open it from another page. */
  creating: boolean;
  open: (habitId: string) => void;
  close: () => void;
  setShowArchived: (show: boolean) => void;
  setCreating: (creating: boolean) => void;
}

/** What the My Habits page is showing. Held here so other pages can open a habit. */
export const useHabitView = create<HabitViewState>((set) => ({
  habitId: null,
  showArchived: false,
  creating: false,
  open: (habitId) => set({ habitId }),
  close: () => set({ habitId: null }),
  setShowArchived: (showArchived) => set({ showArchived }),
  setCreating: (creating) => set({ creating }),
}));
