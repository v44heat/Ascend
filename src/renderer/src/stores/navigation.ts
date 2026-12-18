import { create } from 'zustand';
import type { PageId } from '../navigation';

interface NavigationState {
  page: PageId;
  navigate: (page: PageId) => void;
}

export const useNavigation = create<NavigationState>((set) => ({
  page: 'today',
  navigate: (page) => set({ page }),
}));
