import { describe, expect, it } from 'vitest';
import {
  LEGACY_THEME_STORAGE_KEY,
  THEME_COLORS,
  THEME_STORAGE_KEY,
  readThemePreference,
  resolveTheme,
  writeThemePreference,
  type KeyValueStore,
} from '../src/shared/theme/themePreference';

class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>();

  constructor(initial: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(initial)) {
      this.data.set(key, value);
    }
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const brokenStore: KeyValueStore = {
  getItem: () => {
    throw new Error('storage disabled');
  },
  setItem: () => {
    throw new Error('storage disabled');
  },
  removeItem: () => {
    throw new Error('storage disabled');
  },
};

describe('resolveTheme', () => {
  it('follows the system when no choice was made', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('keeps an explicit choice whatever the system says', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe('readThemePreference', () => {
  it('means "follow the system" when nothing is stored', () => {
    expect(readThemePreference(new MemoryStore())).toBe('system');
    expect(readThemePreference(null)).toBe('system');
  });

  it('reads an explicit 明室 or 暗房 choice', () => {
    expect(readThemePreference(new MemoryStore({ [THEME_STORAGE_KEY]: 'light' }))).toBe('light');
    expect(readThemePreference(new MemoryStore({ [THEME_STORAGE_KEY]: 'dark' }))).toBe('dark');
  });

  it('ignores values it does not know', () => {
    expect(readThemePreference(new MemoryStore({ [THEME_STORAGE_KEY]: 'sepia' }))).toBe('system');
  });

  it('keeps a dark choice saved by the old app, which only stored dark when someone picked it', () => {
    expect(readThemePreference(new MemoryStore({ [LEGACY_THEME_STORAGE_KEY]: 'dark' }))).toBe('dark');
  });

  it('treats the old app\'s "light" as no choice, because it saved light for every visitor', () => {
    expect(readThemePreference(new MemoryStore({ [LEGACY_THEME_STORAGE_KEY]: 'light' }))).toBe('system');
  });

  it('prefers the new key over the old one', () => {
    const store = new MemoryStore({ [THEME_STORAGE_KEY]: 'light', [LEGACY_THEME_STORAGE_KEY]: 'dark' });
    expect(readThemePreference(store)).toBe('light');
  });

  it('falls back to the system when storage throws', () => {
    expect(readThemePreference(brokenStore)).toBe('system');
  });
});

describe('writeThemePreference', () => {
  it('stores an explicit choice and drops the old key', () => {
    const store = new MemoryStore({ [LEGACY_THEME_STORAGE_KEY]: 'dark' });
    writeThemePreference(store, 'light');
    expect(store.data.get(THEME_STORAGE_KEY)).toBe('light');
    expect(store.data.has(LEGACY_THEME_STORAGE_KEY)).toBe(false);
  });

  it('forgets the choice when going back to the system setting', () => {
    const store = new MemoryStore({ [THEME_STORAGE_KEY]: 'dark', [LEGACY_THEME_STORAGE_KEY]: 'light' });
    writeThemePreference(store, 'system');
    expect(store.data.size).toBe(0);
  });

  it('never throws, even when storage is unavailable', () => {
    expect(() => writeThemePreference(brokenStore, 'dark')).not.toThrow();
    expect(() => writeThemePreference(null, 'dark')).not.toThrow();
  });
});

it('gives the browser chrome the page colour of each theme', () => {
  expect(THEME_COLORS).toEqual({ light: '#F3F1EB', dark: '#141310' });
});
