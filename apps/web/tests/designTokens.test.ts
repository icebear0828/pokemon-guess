import { describe, expect, it } from 'vitest';
import indexCss from '../src/index.css?raw';
import { contrastRatio } from './support/contrast';
import { declarationsWhere, lastSelector, parseCssRules, type Declarations } from './support/cssRules';

// Source of truth: Meadow tactile light-game design tokens (晴日原野 / 星夜原野).
const rules = parseCssRules(indexCss);
const isMobileMedia = (path: readonly string[]): boolean =>
  path.some((part) => part.replace(/\s+/g, ' ') === '@media (width < 600px)');

const theme = declarationsWhere(rules, (path) => /^@theme\b/.test(lastSelector(path)));
const darkOverrides = declarationsWhere(rules, (path) =>
  /^\[data-theme=(['"])dark\1\]$/.test(lastSelector(path)),
);
const mobileOverrides = declarationsWhere(
  rules,
  (path) => isMobileMedia(path) && lastSelector(path) === ':root',
);
const rootTokens = declarationsWhere(
  rules,
  (path) => !isMobileMedia(path) && lastSelector(path) === ':root',
);
const light: Declarations = theme;
const dark: Declarations = { ...theme, ...darkOverrides };

function color(tokens: Declarations, name: string): string {
  const value = tokens[`--color-${name}`];
  if (!value) {
    throw new Error(`--color-${name} is not defined`);
  }
  return value.toUpperCase();
}

const LIGHT_COLORS: Record<string, string> = {
  cream: '#FFFBF0',
  'cream-soft': '#F6EFE0',
  'cream-well': '#ECE2CC',
  'cream-inner': '#FFFDF7',
  ink: '#1B3654',
  'ink-2': '#2D4A68',
  'ink-3': '#4E6882',
  outline: '#214266',
  'outline-soft': '#D5C8AF',
  forest: '#247A53',
  'forest-hover': '#2B8B5F',
  'forest-deep': '#165237',
  'forest-ink': '#FFFFFF',
  sky: '#2265A3',
  'sky-soft': '#E4F0FB',
  honey: '#F2CA6B',
  'honey-hover': '#F8D57E',
  'honey-deep': '#C1902F',
  'honey-ink': '#472E06',
  'honey-text': '#7A4D09',
  berry: '#C44555',
  'berry-soft': '#FCECEB',
  'berry-ink': '#8F2635',
  'gold-badge': '#D69628',
  'focus-ring': '#D97B1E',
};

const DARK_COLORS: Record<string, string> = {
  cream: '#182944',
  'cream-soft': '#213658',
  'cream-well': '#2B446D',
  'cream-inner': '#243C61',
  ink: '#F5F0E3',
  'ink-2': '#DFD8C8',
  'ink-3': '#AEC2DA',
  outline: '#7BA3CE',
  'outline-soft': '#38527B',
  forest: '#247A53',
  'forest-hover': '#2C8E61',
  'forest-deep': '#113E29',
  'forest-ink': '#FFFFFF',
  sky: '#8CC9FF',
  'sky-soft': '#203E63',
  honey: '#E5BC63',
  'honey-hover': '#EFC872',
  'honey-deep': '#9F7420',
  'honey-ink': '#2A1A03',
  'honey-text': '#F6CE73',
  berry: '#F38B97',
  'berry-soft': '#3B2334',
  'berry-ink': '#FFB5BE',
  'gold-badge': '#F6CE73',
  'focus-ring': '#F5B84B',
};

describe('colour tokens (晴日原野 / 星夜原野)', () => {
  it('declares every daylight cream-game colour token', () => {
    for (const [name, hex] of Object.entries(LIGHT_COLORS)) {
      expect(color(light, name), `--color-${name}`).toBe(hex);
    }
  });

  it('overrides night indigo-game colours and nothing that light lacks', () => {
    for (const [name, hex] of Object.entries(DARK_COLORS)) {
      expect(color(darkOverrides, name), `--color-${name}`).toBe(hex);
    }
    const lightNames = new Set([...Object.keys(theme), ...Object.keys(rootTokens)]);
    for (const name of Object.keys(darkOverrides)) {
      if (name.startsWith('--')) {
        expect(lightNames.has(name), `${name} is overridden in dark but never declared in light`).toBe(
          true,
        );
      }
    }
  });

  // [foreground, background, minimum]: 4.5 for normal text, 3 for graphics/borders (WCAG 2.2 AA).
  const TEXT_PAIRS: ReadonlyArray<readonly [string, string, number]> = [
    ['ink', 'cream', 4.5],
    ['ink', 'cream-soft', 4.5],
    ['ink', 'cream-well', 4.5],
    ['ink-2', 'cream', 4.5],
    ['ink-2', 'cream-soft', 4.5],
    ['ink-3', 'cream', 4.5],
    ['ink-3', 'cream-soft', 4.5],
    ['sky', 'cream', 4.5],
    ['sky', 'cream-soft', 4.5],
    ['forest-ink', 'forest', 4.5],
    ['honey-ink', 'honey', 4.5],
    ['honey-text', 'cream', 4.5],
    ['berry-ink', 'berry-soft', 4.5],
    ['berry', 'cream', 4.5],
    ['outline', 'cream', 3],
  ];

  it.each(TEXT_PAIRS)('晴日原野 %s on %s reaches %s:1', (fg, bg, min) => {
    expect(contrastRatio(color(light, fg), color(light, bg))).toBeGreaterThanOrEqual(min);
  });

  it.each(TEXT_PAIRS)('星夜原野 %s on %s reaches %s:1', (fg, bg, min) => {
    expect(contrastRatio(color(dark, fg), color(dark, bg))).toBeGreaterThanOrEqual(min);
  });
});

describe('type, radius, shadow, motion and breakpoint tokens', () => {
  it('uses the self-hosted families first, each with metric-matched fallbacks for Latin', () => {
    expect(light['--font-serif']).toMatch(/^"Noto Serif SC Variable",/);
    expect(light['--font-sans']).toMatch(/^"Meadow Sans", "Noto Sans SC Variable",/);
    expect(light['--font-mono']).toMatch(/^"IBM Plex Mono", "IBM Plex Mono Fallback",/);
    expect(light['--font-display']).toMatch(/^"Instrument Serif", "Instrument Serif Fallback",/);

    for (const family of ['IBM Plex Mono Fallback', 'Instrument Serif Fallback']) {
      const face = rules.find(
        (rule) =>
          lastSelector(rule.path) === '@font-face' &&
          rule.declarations['font-family']?.replace(/['"]/g, '') === family,
      );
      expect(face, `@font-face for ${family}`).toBeDefined();
      expect(face?.declarations.src).toMatch(/^local\(/);
      for (const descriptor of [
        'size-adjust',
        'ascent-override',
        'descent-override',
        'line-gap-override',
      ]) {
        expect(face?.declarations[descriptor], `${family} ${descriptor}`).toMatch(/^\d+(\.\d+)?%$/);
      }
    }
  });

  it('defines consistent tactile radii for cards, controls, badges, and pills', () => {
    expect({
      card: light['--radius-card'],
      control: light['--radius-control'],
      chip: light['--radius-chip'],
      option: light['--radius-option'],
    }).toEqual({
      card: '22px',
      control: '15px',
      chip: '999px',
      option: '12px',
    });
  });

  it('defines tactile elevation shadows for both light and dark themes', () => {
    const names = ['card', 'pop', 'dock', 'pill'];
    for (const name of names) {
      expect(light[`--shadow-${name}`], `--shadow-${name}`).toBe(`var(--elevation-${name})`);
      expect(rootTokens[`--elevation-${name}`], `light --elevation-${name}`).toBeTruthy();
      expect(darkOverrides[`--elevation-${name}`], `dark --elevation-${name}`).toBeTruthy();
      expect(darkOverrides[`--elevation-${name}`]).not.toBe(rootTokens[`--elevation-${name}`]);
    }
  });

  it('keeps mobile Chinese text floors at 12px or above', () => {
    const bodySize = Number.parseFloat(mobileOverrides['--text-body'] ?? light['--text-body'] ?? '14');
    const captionSize = Number.parseFloat(
      mobileOverrides['--text-caption'] ?? light['--text-caption'] ?? '13',
    );
    expect(bodySize).toBeGreaterThanOrEqual(12);
    expect(captionSize).toBeGreaterThanOrEqual(12);
  });

  it('defines responsive breakpoints', () => {
    expect(light['--breakpoint-narrow']).toBe('600px');
    expect(light['--breakpoint-mid']).toBe('900px');
    expect(light['--breakpoint-wide']).toBe('1200px');
  });
});

describe('base layer & accessibility', () => {
  it('sets page base styling and color-scheme for both themes', () => {
    const body = declarationsWhere(rules, (path) => lastSelector(path) === 'body');
    expect(body['background-color']).toBe('var(--color-cream)');
    expect(body.color).toBe('var(--color-ink)');
    expect(body['font-family']).toBe('var(--font-sans)');
    expect(declarationsWhere(rules, (path) => lastSelector(path) === ':root')['color-scheme']).toBe(
      'light',
    );
    expect(darkOverrides['color-scheme']).toBe('dark');
  });

  it('draws focus-visible ring from the focus-ring token', () => {
    const focus = declarationsWhere(rules, (path) => lastSelector(path) === ':focus-visible');
    expect(focus.outline).toMatch(/var\(--color-focus-ring\)/);
  });

  it('cuts motion cleanly when prefers-reduced-motion is enabled', () => {
    const reduced = declarationsWhere(rules, (path) =>
      path.some((part) => part.includes('prefers-reduced-motion: reduce')),
    );
    expect(reduced['animation-duration']).toBe('0.01ms !important');
    expect(reduced['animation-delay']).toBe('0s !important');
    expect(reduced['animation-iteration-count']).toBe('1 !important');
    expect(reduced['transition-duration']).toBe('0.01ms !important');
    expect(reduced['transition-delay']).toBe('0s !important');
    expect(reduced['scroll-behavior']).toBe('auto !important');
  });
});

describe('meadow game theme hygiene', () => {
  const componentSources = import.meta.glob<string>('../src/**/*.tsx', {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  it('does not import legacy.css', () => {
    expect(indexCss).not.toMatch(/@import\s+['"]\.\/legacy\.css['"]/);
  });

  it('defines every CSS variable referenced in TSX components', () => {
    const defined = new Set<string>();
    for (const rule of rules) {
      for (const name of Object.keys(rule.declarations)) {
        if (name.startsWith('--')) {
          defined.add(name);
        }
      }
    }
    const missing = new Set<string>();
    for (const [file, source] of Object.entries(componentSources)) {
      for (const match of source.matchAll(/var\((--[\w-]+)/g)) {
        const name = match[1];
        if (name && !defined.has(name) && !name.startsWith('--tw-')) {
          missing.add(`${name} (${file})`);
        }
      }
    }
    expect([...missing]).toEqual([]);
  });
});
