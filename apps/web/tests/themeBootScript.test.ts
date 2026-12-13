import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import indexHtml from '../index.html?raw';
import {
  LEGACY_THEME_STORAGE_KEY,
  THEME_COLORS,
  THEME_STORAGE_KEY,
  readThemePreference,
  resolveTheme,
} from '../src/shared/theme/themePreference';

// The inline script in index.html sets the theme before the first paint, so it
// must reach the same answer as the React provider for every stored state.
function inlineBootScript(): string {
  const code = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)?.[1];
  if (!code) {
    throw new Error('index.html has no inline theme script');
  }
  return code;
}

function runBootScript(prefersDark: boolean | null): void {
  if (prefersDark === null) {
    Reflect.deleteProperty(window, 'matchMedia');
  } else {
    window.matchMedia = (media: string): MediaQueryList =>
      ({ media, matches: media === '(prefers-color-scheme: dark)' && prefersDark }) as unknown as MediaQueryList;
  }
  new Function(inlineBootScript())();
}

const STORED: ReadonlyArray<readonly [string, Record<string, string>]> = [
  ['nothing', {}],
  ['a 明室 choice', { [THEME_STORAGE_KEY]: 'light' }],
  ['a 暗房 choice', { [THEME_STORAGE_KEY]: 'dark' }],
  ['the old dark choice', { [LEGACY_THEME_STORAGE_KEY]: 'dark' }],
  ['the old default light', { [LEGACY_THEME_STORAGE_KEY]: 'light' }],
  ['junk', { [THEME_STORAGE_KEY]: 'sepia' }],
  ['a 明室 choice next to the old dark', { [THEME_STORAGE_KEY]: 'light', [LEGACY_THEME_STORAGE_KEY]: 'dark' }],
];

describe('index.html theme boot script', () => {
  let meta: HTMLMetaElement;

  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#FFFBF0';
    document.head.append(meta);
  });

  afterEach(() => {
    meta.remove();
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, 'matchMedia');
  });

  describe.each([true, false])('when the system prefers dark is %s', (systemDark) => {
    it.each(STORED)('agrees with the provider when storage holds %s', (_label, stored) => {
      for (const [key, value] of Object.entries(stored)) {
        window.localStorage.setItem(key, value);
      }
      const expected = resolveTheme(readThemePreference(window.localStorage), systemDark);
      runBootScript(systemDark);
      expect(document.documentElement.getAttribute('data-theme')).toBe(expected);
      expect(meta.content).toBe(THEME_COLORS[expected]);
    });
  });

  it('still follows the system when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage disabled');
    });
    runBootScript(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('shows 明室 in browsers without matchMedia', () => {
    runBootScript(null);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('ships the theme-color meta the script updates', () => {
    expect(indexHtml).toMatch(/<meta name="theme-color" content="#FFFBF0" \/>/);
  });
});
