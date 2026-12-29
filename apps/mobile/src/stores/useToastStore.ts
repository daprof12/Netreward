import { create } from 'zustand';

export type ToastType = 'success' | 'warning' | 'danger' | 'error';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastStore {
  toasts: Toast[];
  showToast: (message: string, type: ToastType) => void;
  removeToast: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  showToast: (message, type) => {
    const id = Math.random().toString(36).substring(2, 9);
    // The same text again replaces the old one, and at most three are shown.
    set((state) => ({
      toasts: [...state.toasts.filter((t) => t.message !== message), { id, message, type }].slice(-3)
    }));

    // Long enough to read: problems and longer texts stay longer.
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id)
      }));
    }, Math.min(10_000, (type === 'success' ? 3000 : 4500) + String(message).length * 40));
  },
  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id)
    }))
}));
