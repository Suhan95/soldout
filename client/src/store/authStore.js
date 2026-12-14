import { create } from 'zustand';
import { api } from '../api/client';

export const useAuthStore = create((set, get) => ({
  user: null,
  token: localStorage.getItem('soldout_token') || null,
  loading: false,
  initialized: false,

  initialize: async () => {
    const token = get().token;
    if (!token) {
      set({ initialized: true, user: null });
      return;
    }
    try {
      const res = await api.get('/auth/me');
      set({ user: res.data.data.user, initialized: true });
    } catch {
      localStorage.removeItem('soldout_token');
      set({ user: null, token: null, initialized: true });
    }
  },

  login: async ({ email, password }) => {
    set({ loading: true });
    try {
      const res = await api.post('/auth/login', { email, password });
      const { token, user } = res.data.data;
      localStorage.setItem('soldout_token', token);
      set({ token, user, loading: false, initialized: true });
      return user;
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  register: async ({ name, email, password }) => {
    set({ loading: true });
    try {
      const res = await api.post('/auth/register', { name, email, password });
      const { token, user } = res.data.data;
      localStorage.setItem('soldout_token', token);
      set({ token, user, loading: false, initialized: true });
      return user;
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  logout: () => {
    localStorage.removeItem('soldout_token');
    set({ user: null, token: null });
  },
}));
