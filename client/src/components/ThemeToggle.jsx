import { useEffect, useRef, useState } from 'react';
import { Sun, Moon, Monitor, Check } from 'lucide-react';
import { useThemeStore } from '../store/themeStore';

const OPTIONS = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

export default function ThemeToggle({ variant = 'dropdown' }) {
  const { mode, resolvedTheme, setThemeMode } = useThemeStore();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (variant === 'segmented') {
    return (
      <div className="inline-flex items-center rounded-xl border border-[#E2E2E2] bg-[#F5F5F5] p-1 dark:border-[#2B2B2B] dark:bg-[#0A0A0A]">
        {OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setThemeMode(opt.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#F5B301] text-[#0A0A0A]'
                  : 'text-[#5F5F5F] hover:text-[#0A0A0A] dark:text-[#A8A8A8] dark:hover:text-[#FFFFFF]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {opt.label}
            </button>
          );
        })}
      </div>
    );
  }

  const ActiveIcon = resolvedTheme === 'dark' ? Moon : Sun;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle theme"
        title={`Theme: ${mode} (${resolvedTheme})`}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E2E2E2] bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#F5B301] dark:border-[#2B2B2B] dark:bg-[#161616] dark:text-[#FFFFFF]"
      >
        <ActiveIcon className="h-4 w-4 text-[#855800] dark:text-[#F5B301]" />
        <span className="hidden capitalize sm:inline">{mode}</span>
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-36 overflow-hidden rounded-xl border border-[#E2E2E2] bg-[#FFFFFF] p-1 shadow-xl dark:border-[#2B2B2B] dark:bg-[#161616]">
          {OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setThemeMode(opt.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#F5B301] font-semibold text-[#0A0A0A]'
                    : 'text-[#0A0A0A] hover:bg-[#F5F5F5] dark:text-[#FFFFFF] dark:hover:bg-[#2B2B2B]/60'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </span>
                {active && <Check className="h-3.5 w-3.5" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
