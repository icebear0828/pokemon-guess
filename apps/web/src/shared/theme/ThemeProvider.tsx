import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  DARK_SCHEME_QUERY,
  THEME_COLORS,
  readThemePreference,
  resolveTheme,
  writeThemePreference,
  type KeyValueStore,
  type ThemeMode,
  type ThemePreference,
} from './themePreference';

export type { ThemeMode, ThemePreference } from './themePreference';

interface ThemeContextValue {
  /** The theme on screen. */
  readonly theme: ThemeMode;
  /** What the visitor chose; 'system' follows the operating system. */
  readonly preference: ThemePreference;
  readonly setPreference: (next: ThemePreference) => void;
  /** Switches to the other theme and remembers it as an explicit choice. */
  readonly toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function browserStorage(): KeyValueStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function darkSchemeQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return null;
  }
  return window.matchMedia(DARK_SCHEME_QUERY);
}

function subscribeToSystemScheme(onChange: () => void): () => void {
  const query = darkSchemeQuery();
  if (!query) {
    return () => undefined;
  }
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function systemPrefersDark(): boolean {
  return darkSchemeQuery()?.matches ?? false;
}

function serverPrefersDark(): boolean {
  return false;
}

export function ThemeProvider({ children }: { readonly children: ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>(() => readThemePreference(browserStorage()));
  const prefersDark = useSyncExternalStore(subscribeToSystemScheme, systemPrefersDark, serverPrefersDark);
  const theme = resolveTheme(preference, prefersDark);

  useEffect(() => {
    writeThemePreference(browserStorage(), preference);
  }, [preference]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setPreference(theme === 'dark' ? 'light' : 'dark');
  }, [theme]);

  const value = useMemo(
    () => ({ theme, preference, setPreference, toggleTheme }),
    [theme, preference, toggleTheme],
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
