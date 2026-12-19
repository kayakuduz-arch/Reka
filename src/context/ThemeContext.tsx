import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type AppThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'reka_app_theme_v1';

function readStoredAppTheme(): AppThemeMode {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'dark') return 'dark';
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export function applyAppThemeToDocument(mode: AppThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-app-theme', mode);
  root.classList.toggle('reka-dark', mode === 'dark');

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', mode === 'dark' ? '#0B0E11' : '#F4F8FA');
  }
  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (colorSchemeMeta) {
    colorSchemeMeta.setAttribute('content', mode === 'dark' ? 'dark' : 'light');
  }
}

interface ThemeContextValue {
  appTheme: AppThemeMode;
  isDark: boolean;
  setAppTheme: (mode: AppThemeMode) => void;
  toggleAppTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appTheme, setAppThemeState] = useState<AppThemeMode>(() => {
    const initial = readStoredAppTheme();
    applyAppThemeToDocument(initial);
    return initial;
  });

  useEffect(() => {
    applyAppThemeToDocument(appTheme);
    try {
      localStorage.setItem(STORAGE_KEY, appTheme);
    } catch {
      // ignore storage errors
    }
  }, [appTheme]);

  const setAppTheme = useCallback((mode: AppThemeMode) => {
    setAppThemeState(mode);
  }, []);

  const toggleAppTheme = useCallback(() => {
    setAppThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      appTheme,
      isDark: appTheme === 'dark',
      setAppTheme,
      toggleAppTheme,
    }),
    [appTheme, setAppTheme, toggleAppTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      appTheme: 'light',
      isDark: false,
      setAppTheme: () => {},
      toggleAppTheme: () => {},
    };
  }
  return ctx;
}
