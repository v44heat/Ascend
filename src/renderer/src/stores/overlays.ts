import { create } from 'zustand';

interface OverlayState {
  searching: boolean;
  helping: boolean;
  toggleSearch: () => void;
  closeSearch: () => void;
  setHelping: (helping: boolean) => void;
}

/** The two app-wide overlays that any page, shortcut or command can open. */
export const useOverlays = create<OverlayState>((set) => ({
  searching: false,
  helping: false,
  toggleSearch: () => set((state) => ({ searching: !state.searching })),
  closeSearch: () => set({ searching: false }),
  setHelping: (helping) => set({ helping }),
}));
