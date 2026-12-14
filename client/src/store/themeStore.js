import { create } from 'zustand';

function getStoredMode(userId = null) {
  if (typeof window === 'undefined') return 'dark';
  const uid = userId || localStorage.getItem('soldout_active_uid');
  const saved = (uid && localStorage.getItem(`soldout_theme_${uid}`)) || localStorage.getItem('soldout_theme');
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'dark';
}

export function resolveTheme(mode) {
  if (typeof window === 'undefined') return 'dark';
  if (mode === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return mode === 'light' ? 'light' : 'dark';
}

function applyThemeToDom(resolved) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(resolved);
  root.style.colorScheme = resolved;
}

let mediaListenerBound = false;

export const useThemeStore = create((set, get) => ({
  mode: getStoredMode(),
  resolvedTheme: resolveTheme(getStoredMode()),
  userId: null,

  initTheme: (userId = null) => {
    if (userId) {
      localStorage.setItem('soldout_active_uid', userId);
    }
    const mode = getStoredMode(userId);
    const resolved = resolveTheme(mode);
    applyThemeToDom(resolved);
    set({ mode, resolvedTheme: resolved, userId: userId || get().userId });

    if (!mediaListenerBound && typeof window !== 'undefined') {
      mediaListenerBound = true;
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', () => {
        const currentMode = get().mode;
        if (currentMode === 'system') {
          const nextResolved = resolveTheme('system');
          applyThemeToDom(nextResolved);
          set({ resolvedTheme: nextResolved });
        }
      });
    }
  },

  setThemeMode: (mode) => {
    const valid = mode === 'light' || mode === 'dark' || mode === 'system' ? mode : 'dark';
    const uid = get().userId || localStorage.getItem('soldout_active_uid');
    localStorage.setItem('soldout_theme', valid);
    if (uid) {
      localStorage.setItem(`soldout_theme_${uid}`, valid);
    }
    const resolved = resolveTheme(valid);
    applyThemeToDom(resolved);
    set({ mode: valid, resolvedTheme: resolved });
  },

  cycleTheme: () => {
    const order = ['dark', 'light', 'system'];
    const idx = order.indexOf(get().mode);
    const next = order[(idx + 1) % order.length];
    get().setThemeMode(next);
  },
}));
