'use client';

import { useTheme } from '@/context/ThemeProvider';

const OPTIONS = [
  { value: 'light', label: 'Chiaro' },
  { value: 'dark', label: 'Scuro' },
  { value: 'system', label: 'Auto' },
] as const;

export function ThemeToggle() {
  const { mode, setMode } = useTheme();

  return (
    <div className="inline-flex rounded-lg border border-black/10 dark:border-white/15 p-0.5 text-xs">
      {OPTIONS.map((opt) => (
        <button
          key={opt.value}
          onClick={() => setMode(opt.value)}
          className={`px-2.5 py-1 rounded-md transition-colors ${
            mode === opt.value
              ? 'bg-brand text-white'
              : 'text-black/60 dark:text-white/60 hover:bg-black/5 dark:hover:bg-white/10'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
