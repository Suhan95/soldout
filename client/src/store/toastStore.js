import { create } from 'zustand';

let nextId = 1;

export const useToastStore = create((set) => ({
  toasts: [],
  push: ({ type = 'info', title, message, duration = 3800 }) => {
    const id = nextId++;
    set((state) => ({
      toasts: [...state.toasts, { id, type, title, message }],
    }));
    if (duration > 0) {
      setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        }));
      }, duration);
    }
    return id;
  },
  dismiss: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
  success: (message, title = 'Success') =>
    useToastStore.getState().push({ type: 'success', title, message }),
  error: (message, title = 'Error') =>
    useToastStore.getState().push({ type: 'error', title, message, duration: 5000 }),
}));
