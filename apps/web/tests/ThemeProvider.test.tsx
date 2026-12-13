import './setup';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider, useTheme } from '../src/shared/theme/ThemeProvider';
import { LEGACY_THEME_STORAGE_KEY, THEME_STORAGE_KEY } from '../src/shared/theme/themePreference';

const DARK_QUERY = '(prefers-color-scheme: dark)';

class FakeMediaQueryList extends EventTarget {
  matches: boolean;
  readonly media: string;
  listeners = 0;

  constructor(media: string, matches: boolean) {
    super();
    this.media = media;
    this.matches = matches;
  }

  override addEventListener(
    type: string,
    callback: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if (type === 'change' && callback) {
      this.listeners += 1;
    }
    super.addEventListener(type, callback, options);
  }

  override removeEventListener(
    type: string,
    callback: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ): void {
    if (type === 'change' && callback) {
      this.listeners -= 1;
    }
    super.removeEventListener(type, callback, options);
  }
}

function installSystemScheme(prefersDark: boolean) {
  const query = new FakeMediaQueryList(DARK_QUERY, prefersDark);
  window.matchMedia = (media: string): MediaQueryList => {
    if (media !== DARK_QUERY) {
      throw new Error(`Unexpected media query: ${media}`);
    }
    return query as unknown as MediaQueryList;
  };
  return {
    query,
    set(next: boolean): void {
      query.matches = next;
      act(() => {
        query.dispatchEvent(new Event('change'));
      });
    },
  };
}

function Probe() {
  const { theme, preference, toggleTheme, setPreference } = useTheme();
  return (
    <div>
      <output aria-label="theme">{theme}</output>
      <output aria-label="preference">{preference}</output>
      <button type="button" onClick={toggleTheme}>
        toggle
      </button>
      <button type="button" onClick={() => setPreference('system')}>
        system
      </button>
    </div>
  );
}

function renderProvider() {
  return render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
}

const shownTheme = (): string | undefined => document.documentElement.dataset.theme;

describe('ThemeProvider', () => {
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
    Reflect.deleteProperty(window, 'matchMedia');
  });

  it('follows a dark system setting on the first visit and saves nothing', () => {
    installSystemScheme(true);
    renderProvider();
    expect(shownTheme()).toBe('dark');
    expect(screen.getByLabelText('theme')).toHaveTextContent('dark');
    expect(screen.getByLabelText('preference')).toHaveTextContent('system');
    expect(meta.content).toBe('#182944');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('switches with the system while no choice is saved', () => {
    const system = installSystemScheme(true);
    renderProvider();
    system.set(false);
    expect(shownTheme()).toBe('light');
    expect(meta.content).toBe('#FFFBF0');
  });

  it('saves a manual switch, which then outlives system changes', () => {
    const system = installSystemScheme(true);
    renderProvider();
    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
    expect(shownTheme()).toBe('light');
    expect(screen.getByLabelText('preference')).toHaveTextContent('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    system.set(false);
    system.set(true);
    expect(shownTheme()).toBe('light');
  });

  it('forgets the saved choice when set back to the system', () => {
    const system = installSystemScheme(false);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    renderProvider();
    expect(shownTheme()).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: 'system' }));
    expect(shownTheme()).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    system.set(true);
    expect(shownTheme()).toBe('dark');
  });

  it('carries over a dark choice from the old app and removes its key', () => {
    installSystemScheme(false);
    window.localStorage.setItem(LEGACY_THEME_STORAGE_KEY, 'dark');
    renderProvider();
    expect(shownTheme()).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY)).toBeNull();
  });

  it('stops listening to the system when unmounted', () => {
    const system = installSystemScheme(false);
    const { unmount } = renderProvider();
    expect(system.query.listeners).toBe(1);
    unmount();
    expect(system.query.listeners).toBe(0);
  });

  it('falls back to 明室 in browsers without matchMedia', () => {
    renderProvider();
    expect(shownTheme()).toBe('light');
  });
});
