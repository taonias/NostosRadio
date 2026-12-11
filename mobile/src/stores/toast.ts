import { create } from 'zustand';

export type Toast = { id: number; message: string; actionLabel?: string; onAction?: () => void };

type ToastState = {
  toast: Toast | null;
  show: (message: string, action?: { label: string; onPress: () => void }) => void;
  hide: () => void;
};

let counter = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export const useToast = create<ToastState>((set) => ({
  toast: null,
  show: (message, action) => {
    clearTimeout(timer);
    set({ toast: { id: ++counter, message, actionLabel: action?.label, onAction: action?.onPress } });
    timer = setTimeout(() => set({ toast: null }), action ? 5000 : 3000);
  },
  hide: () => {
    clearTimeout(timer);
    set({ toast: null });
  },
}));

export const toast = (message: string, action?: { label: string; onPress: () => void }) => useToast.getState().show(message, action);
