/**
 * 明室 (light) / 暗房 (dark) theme preference. Pure: storage is passed in, so the
 * provider and the tests share these rules, and index.html's boot script mirrors
 * them by hand (tests/themeBootScript.test.ts keeps the two in step).
 */
export type ThemeMode = 'light' | 'dark';
export type ThemePreference = ThemeMode | 'system';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const THEME_STORAGE_KEY = 'pokemon_guess_theme_preference';

/**
 * The old app wrote this key on every visit, 'light' by default, so only a stored
 * 'dark' means someone actually chose a theme.
 */
export const LEGACY_THEME_STORAGE_KEY = 'pokemon_guess_theme';

export const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)';

/** Page colour of each theme, for <meta name="theme-color">. */
export const THEME_COLORS: Readonly<Record<ThemeMode, string>> = {
  light: '#F3F1EB',
  dark: '#141310',
};

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ThemeMode {
  if (preference === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return preference;
}

export function readThemePreference(store: KeyValueStore | null): ThemePreference {
  if (!store) {
    return 'system';
  }
  try {
    const saved = store.getItem(THEME_STORAGE_KEY);
    if (isThemeMode(saved)) {
      return saved;
    }
    return store.getItem(LEGACY_THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'system';
  } catch {
    return 'system';
  }
}

export function writeThemePreference(store: KeyValueStore | null, preference: ThemePreference): void {
  if (!store) {
    return;
  }
  try {
    if (preference === 'system') {
      store.removeItem(THEME_STORAGE_KEY);
    } else {
      store.setItem(THEME_STORAGE_KEY, preference);
    }
    store.removeItem(LEGACY_THEME_STORAGE_KEY);
  } catch {
    // Storage blocked (private mode, policy): the choice lasts for this visit only.
  }
}
