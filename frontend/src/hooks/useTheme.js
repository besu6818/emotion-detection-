import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'emo-theme';
const DARK  = 'dark';
const LIGHT = 'light';

/**
 * Applies the theme class to <html> — required for Tailwind darkMode:'class'.
 * Also writes to localStorage so the preference persists across sessions.
 */
function applyTheme(theme) {
  const root = document.documentElement;   // <html>
  root.classList.remove(DARK, LIGHT);
  root.classList.add(theme);
  // Keep body in sync for any legacy CSS that targets body.dark / body.light
  document.body.classList.remove(DARK, LIGHT);
  document.body.classList.add(theme);
  localStorage.setItem(STORAGE_KEY, theme);
}

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    // 1. Saved preference
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === DARK || saved === LIGHT) return saved;
    // 2. OS preference
    if (window.matchMedia?.('(prefers-color-scheme: light)').matches) return LIGHT;
    return DARK;
  });

  // Apply whenever theme changes
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggle = useCallback(() => {
    setTheme(t => (t === DARK ? LIGHT : DARK));
  }, []);

  const setDark  = useCallback(() => setTheme(DARK),  []);
  const setLight = useCallback(() => setTheme(LIGHT), []);

  return { theme, toggle, setDark, setLight, isDark: theme === DARK };
}
