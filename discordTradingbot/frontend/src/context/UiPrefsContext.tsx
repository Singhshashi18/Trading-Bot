'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type Density = 'comfortable' | 'compact';
export type ToastKind = 'ok' | 'error' | 'info';
export type ToastItem = { id: string; title?: string; message: string; kind: ToastKind };

type UiPrefsContextValue = {
  density: Density;
  setDensity: (d: Density) => void;
  toggleDensity: () => void;
  toasts: ToastItem[];
  pushToast: (message: string, kind?: ToastKind, title?: string) => void;
  dismissToast: (id: string) => void;
};

const DENSITY_KEY = 'alert_desk_density';
const UiPrefsContext = createContext<UiPrefsContextValue | null>(null);

export function UiPrefsProvider({ children }: { children: ReactNode }) {
  const [density, setDensityState] = useState<Density>('comfortable');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DENSITY_KEY);
      if (saved === 'compact' || saved === 'comfortable') setDensityState(saved);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.density = density;
    try {
      localStorage.setItem(DENSITY_KEY, density);
    } catch {
      /* ignore */
    }
  }, [density]);

  const setDensity = useCallback((d: Density) => setDensityState(d), []);
  const toggleDensity = useCallback(
    () => setDensityState((d) => (d === 'comfortable' ? 'compact' : 'comfortable')),
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((message: string, kind: ToastKind = 'ok', title?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, message, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const value = useMemo(
    () => ({ density, setDensity, toggleDensity, toasts, pushToast, dismissToast }),
    [density, setDensity, toggleDensity, toasts, pushToast, dismissToast]
  );

  return <UiPrefsContext.Provider value={value}>{children}</UiPrefsContext.Provider>;
}

export function useUiPrefs() {
  const ctx = useContext(UiPrefsContext);
  if (!ctx) throw new Error('useUiPrefs must be used within UiPrefsProvider');
  return ctx;
}
