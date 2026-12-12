import { create } from 'zustand';

export type ToastTone = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  detail?: string;
  action?: { label: string; run: () => void };
  /** How many times this same message was raised while it was showing. */
  count: number;
}

interface ToastState {
  toasts: Toast[];
  push: (toast: Omit<Toast, 'id' | 'count'>) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;
const MAX_VISIBLE = 3;

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (toast) =>
    set((state) => {
      // The same message again (a repeated failure, say) counts up instead of stacking.
      const same = state.toasts.find(
        (item) =>
          !item.action &&
          !toast.action &&
          item.tone === toast.tone &&
          item.title === toast.title &&
          item.detail === toast.detail,
      );
      if (same) {
        return {
          toasts: state.toasts.map((item) =>
            item.id === same.id ? { ...item, count: item.count + 1 } : item,
          ),
        };
      }
      return {
        toasts: [...state.toasts, { ...toast, id: nextId++, count: 1 }].slice(-MAX_VISIBLE),
      };
    }),
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}));
