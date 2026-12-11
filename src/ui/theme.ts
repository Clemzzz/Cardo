import { useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'cardo:theme';
const listeners = new Set<(theme: ThemeMode) => void>();

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

let currentTheme: ThemeMode = readInitialTheme();

export function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.style.colorScheme = theme;
}

applyThemeToDom(currentTheme);

export function getTheme(): ThemeMode {
  return currentTheme;
}

export function setTheme(next: ThemeMode): void {
  if (currentTheme === next) {
    applyThemeToDom(next);
    return;
  }
  currentTheme = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }
  applyThemeToDom(next);
  for (const listener of listeners) {
    listener(next);
  }
}

export function toggleThemeMode(): ThemeMode {
  const next: ThemeMode = currentTheme === 'dark' ? 'light' : 'dark';
  setTheme(next);
  return next;
}

export function subscribeTheme(listener: (theme: ThemeMode) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheme() {
  const [theme, setLocalTheme] = useState<ThemeMode>(currentTheme);

  useEffect(() => {
    applyThemeToDom(currentTheme);
    setLocalTheme(currentTheme);
    return subscribeTheme(setLocalTheme);
  }, []);

  return {
    theme,
    isDark: theme === 'dark',
    setTheme,
    toggleTheme: toggleThemeMode,
  };
}
