import { create } from 'zustand';

interface ProjectViewState {
  /** The project being walked through, or `null` for the list of goals and projects. */
  projectId: string | null;
  /** A milestone to bring into view, for example when it was chosen on the calendar. */
  milestoneId: string | null;
  showArchived: boolean;
  open: (projectId: string, milestoneId?: string) => void;
  close: () => void;
  setShowArchived: (show: boolean) => void;
}

/** What the Goals & Projects page is showing. Held here so other pages can open a project. */
export const useProjectView = create<ProjectViewState>((set) => ({
  projectId: null,
  milestoneId: null,
  showArchived: false,
  open: (projectId, milestoneId) => set({ projectId, milestoneId: milestoneId ?? null }),
  close: () => set({ projectId: null, milestoneId: null }),
  setShowArchived: (showArchived) => set({ showArchived }),
}));
