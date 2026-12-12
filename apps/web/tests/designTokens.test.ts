import { describe, expect, it } from 'vitest';
import indexCss from '../src/index.css?raw';
import legacyCss from '../src/legacy.css?raw';
import { contrastRatio } from './support/contrast';
import { declarationsWhere, lastSelector, parseCssRules, type Declarations } from './support/cssRules';

// Source of truth: the canvas boards 设计规范 · 基础 and 设计规范 · 布局与无障碍.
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
  paper: '#F3F1EB',
  card: '#FFFEFA',
  raised: '#FFFFFF',
  well: '#F5F2EA',
  ink: '#16150F',
  'ink-2': '#2C2A23',
  'ink-3': '#5C5A52',
  'ink-4': '#6A675E',
  'ink-5': '#77746A',
  vermilion: '#D9381E',
  'vermilion-ink': '#B8331A',
  score: '#C2361B',
  grease: '#E2401C',
  'seal-light': '#DE4628',
  seal: '#C9351A',
  'seal-deep': '#B72D15',
  'seal-ink': '#FFF5EC',
  film: '#25241F',
  'film-end': '#171612',
  'film-frame': '#0B0A08',
  print: '#ECE9E1',
  amber: '#F4A940',
  'amber-dim': '#B39A68',
  'film-muted': '#918C7F',
  engraving: '#DCD8CD',
};

const DARK_COLORS: Record<string, string> = {
  paper: '#141310',
  card: '#1E1D19',
  raised: '#24231E',
  well: '#2A2924',
  ink: '#EDE9DF',
  'ink-2': '#D6D1C4',
  'ink-3': '#A9A396',
  'ink-4': '#9A9488',
  'ink-5': '#918B7E',
  vermilion: '#F0603F',
  'vermilion-ink': '#F27A5C',
  score: '#F26D4F',
  film: '#2C2B26',
  'film-end': '#22211C',
  print: '#E0DCD2',
  'film-muted': '#9A9588',
};

describe('colour tokens (明室 / 暗房)', () => {
  it('declares every 明室 colour from the foundations spec', () => {
    for (const [name, hex] of Object.entries(LIGHT_COLORS)) {
      expect(color(light, name), `--color-${name}`).toBe(hex);
    }
  });

  it('overrides the 暗房 colours from the darkroom spec and nothing that the light theme lacks', () => {
    for (const [name, hex] of Object.entries(DARK_COLORS)) {
      expect(color(darkOverrides, name), `--color-${name}`).toBe(hex);
    }
    const lightNames = new Set([...Object.keys(theme), ...Object.keys(rootTokens)]);
    for (const name of Object.keys(darkOverrides)) {
      if (name.startsWith('--')) {
        expect(lightNames.has(name), `${name} is overridden in 暗房 but never declared for 明室`).toBe(true);
      }
    }
  });

  // [foreground, background, minimum]: 4.5 for text, 3 for graphics (WCAG 2.2 AA).
  const TEXT_PAIRS: ReadonlyArray<readonly [string, string, number]> = [
    ['ink', 'card', 4.5],
    ['ink', 'paper', 4.5],
    ['ink-2', 'card', 4.5],
    ['ink-2', 'paper', 4.5],
    ['ink-3', 'card', 4.5],
    ['ink-3', 'paper', 4.5],
    ['ink-4', 'card', 4.5],
    ['ink-4', 'paper', 4.5],
    ['ink-5', 'card', 4.5],
    ['ink-5', 'raised', 4.5],
    ['vermilion-ink', 'card', 4.5],
    ['vermilion-ink', 'paper', 4.5],
    ['score', 'card', 4.5],
    ['vermilion', 'card', 3],
    ['grease', 'print', 3],
    ['seal-ink', 'seal', 4.5],
    // Film labels sit on a gradient: check the lighter top colour, the worst case.
    ['amber', 'film', 4.5],
    ['amber-dim', 'film', 4.5],
    ['film-muted', 'film', 4.5],
  ];

  it.each(TEXT_PAIRS)('明室 %s on %s reaches %s:1', (fg, bg, min) => {
    expect(contrastRatio(color(light, fg), color(light, bg))).toBeGreaterThanOrEqual(min);
  });

  it.each(TEXT_PAIRS)('暗房 %s on %s reaches %s:1', (fg, bg, min) => {
    expect(contrastRatio(color(dark, fg), color(dark, bg))).toBeGreaterThanOrEqual(min);
  });
});

describe('type, radius, shadow, motion and breakpoint tokens', () => {
  it('uses the self-hosted families first, each with a metric-matched fallback for the Latin ones', () => {
    expect(light['--font-serif']).toMatch(/^"Noto Serif SC Variable",/);
    expect(light['--font-sans']).toMatch(/^"Noto Sans SC Variable",/);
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
      for (const descriptor of ['size-adjust', 'ascent-override', 'descent-override', 'line-gap-override']) {
        expect(face?.declarations[descriptor], `${family} ${descriptor}`).toMatch(/^\d+(\.\d+)?%$/);
      }
    }
  });

  // [name, size, line-height, weight, letter-spacing]; family noted in index.css.
  const DESKTOP_SCALE: ReadonlyArray<readonly [string, string, string, string, string?]> = [
    ['points', '54px', '50px', '400'],
    ['name-xl', '38px', '46px', '900', '0.04em'],
    ['numeral', '38px', '30px', '400'],
    ['name-input', '28px', '36px', '700'],
    ['card-title', '22px', '28px', '900', '0.1em'],
    ['latin', '22px', '26px', '400'],
    ['wordmark', '19px', '26px', '900', '0.08em'],
    ['option', '17px', '24px', '700'],
    ['value', '16px', '24px', '700'],
    ['lore', '14px', '23px', '500'],
    ['button', '17px', '24px', '800', '0.2em'],
    ['button-2', '15px', '22px', '700'],
    ['nav', '15px', '22px', '500'],
    ['label', '13px', '18px', '700'],
    ['body', '14px', '22px', '400'],
    ['caption', '13px', '20px', '400'],
    ['meta', '12px', '18px', '400'],
    ['stat', '12px', '15px', '500'],
    ['tag', '11px', '14px', '400'],
    ['film-label', '11px', '14px', '400'],
    ['eyebrow', '10px', '14px', '400', '0.2em'],
    ['eyebrow-row', '9.5px', '12px', '400', '0.18em'],
  ];

  it.each(DESKTOP_SCALE)('text-%s is %s / %s, weight %s', (name, size, lineHeight, weight, tracking) => {
    expect(light[`--text-${name}`]).toBe(size);
    expect(light[`--text-${name}--line-height`]).toBe(lineHeight);
    expect(light[`--text-${name}--font-weight`]).toBe(weight);
    expect(light[`--text-${name}--letter-spacing`]).toBe(tracking);
  });

  // Below 600px (手机). Sizes from the spec's mobile column; never under the minimums.
  const MOBILE_SCALE: ReadonlyArray<readonly [string, string, string]> = [
    ['points', '46px', '42px'],
    ['name-xl', '32px', '40px'],
    ['numeral', '32px', '26px'],
    ['name-input', '22px', '30px'],
    ['card-title', '17px', '22px'],
    ['latin', '19px', '24px'],
    ['wordmark', '16px', '22px'],
    ['option', '16px', '24px'],
    ['value', '15px', '22px'],
    ['lore', '13.5px', '22px'],
    ['button', '16px', '24px'],
    ['button-2', '14px', '20px'],
    ['label', '12.5px', '18px'],
    ['body', '12.5px', '20px'],
    ['caption', '12px', '18px'],
    ['stat', '11px', '14px'],
    ['film-label', '10px', '13px'],
    ['eyebrow', '9px', '12px'],
    ['eyebrow-row', '8.5px', '11px'],
  ];

  it.each(MOBILE_SCALE)('text-%s drops to %s / %s on phones', (name, size, lineHeight) => {
    expect(mobileOverrides[`--text-${name}`]).toBe(size);
    expect(mobileOverrides[`--text-${name}--line-height`]).toBe(lineHeight);
  });

  // Tailwind resolves text-<name> to the colour when both exist, which silently drops the size.
  it('never gives a size the name of a colour', () => {
    for (const [name] of DESKTOP_SCALE) {
      expect(light[`--color-${name}`], `text-${name} would set a colour, not a size`).toBeUndefined();
    }
  });

  it('keeps Chinese text at 12px or more on phones (labels 11, digits 10, decorative Latin 8.5)', () => {
    const floors: Record<string, number> = { tag: 11, stat: 11, 'film-label': 10, eyebrow: 8.5, 'eyebrow-row': 8.5 };
    for (const [name] of DESKTOP_SCALE) {
      const size = Number.parseFloat(mobileOverrides[`--text-${name}`] ?? light[`--text-${name}`] ?? '0');
      expect(size, name).toBeGreaterThanOrEqual(floors[name] ?? 12);
    }
  });

  it('names the radii after the objects that use them', () => {
    expect({
      redact: light['--radius-redact'],
      frame: light['--radius-frame'],
      strip: light['--radius-strip'],
      seal: light['--radius-seal'],
      card: light['--radius-card'],
      option: light['--radius-option'],
      control: light['--radius-control'],
      chip: light['--radius-chip'],
    }).toEqual({
      redact: '1px',
      frame: '2px',
      strip: '3px',
      seal: '5px',
      card: '6px',
      option: '8px',
      control: '12px',
      chip: '999px',
    });
  });

  // Tailwind writes shadow values into the utility itself, so each shadow-* token points at an
  // --elevation-* variable that 暗房 can override.
  it('defines every shadow for both themes', () => {
    const names = ['card', 'pop', 'lens', 'film', 'press', 'bar'];
    for (const name of names) {
      expect(light[`--shadow-${name}`], `--shadow-${name}`).toBe(`var(--elevation-${name})`);
      expect(rootTokens[`--elevation-${name}`], `明室 --elevation-${name}`).toBeTruthy();
      expect(darkOverrides[`--elevation-${name}`], `暗房 --elevation-${name}`).toBeTruthy();
      expect(darkOverrides[`--elevation-${name}`]).not.toBe(rootTokens[`--elevation-${name}`]);
    }
  });

  it('carries the motion durations and the stamp curve', () => {
    expect(light['--ease-stamp']).toBe('cubic-bezier(0.3, 1.5, 0.5, 1)');
    expect({
      press: rootTokens['--dur-press'],
      shake: rootTokens['--dur-shake'],
      fade: rootTokens['--dur-fade'],
      draw: rootTokens['--dur-draw'],
      crossfade: rootTokens['--dur-crossfade'],
      develop: rootTokens['--dur-develop'],
      reveal: rootTokens['--dur-reveal'],
      stamp: rootTokens['--dur-stamp'],
      drawDelay: rootTokens['--delay-draw'],
      stampDelay: rootTokens['--delay-stamp'],
    }).toEqual({
      press: '120ms',
      shake: '450ms',
      fade: '600ms',
      draw: '800ms',
      crossfade: '900ms',
      develop: '1500ms',
      reveal: '1800ms',
      stamp: '550ms',
      drawDelay: '250ms',
      stampDelay: '1100ms',
    });
  });

  it('adds the spec breakpoints (窄屏 600, 中屏 900, 宽屏 1200)', () => {
    expect(light['--breakpoint-narrow']).toBe('600px');
    expect(light['--breakpoint-mid']).toBe('900px');
    expect(light['--breakpoint-wide']).toBe('1200px');
  });
});

describe('base layer', () => {
  it('sets the page from tokens and tells the browser which scheme is showing', () => {
    const body = declarationsWhere(rules, (path) => lastSelector(path) === 'body');
    expect(body['background-color']).toBe('var(--color-paper)');
    expect(body.color).toBe('var(--color-ink)');
    expect(body['font-family']).toBe('var(--font-sans)');
    expect(declarationsWhere(rules, (path) => lastSelector(path) === ':root')['color-scheme']).toBe('light');
    expect(darkOverrides['color-scheme']).toBe('dark');
  });

  it('draws the focus ring in vermilion', () => {
    const focus = declarationsWhere(rules, (path) => lastSelector(path) === ':focus-visible');
    expect(focus.outline).toMatch(/var\(--color-vermilion\)/);
  });

  it('cuts motion to an instant when the visitor asks for less', () => {
    const reduced = declarationsWhere(
      rules,
      (path) => path.some((part) => part.includes('prefers-reduced-motion: reduce')),
    );
    expect(reduced['animation-duration']).toBe('0.01ms !important');
    expect(reduced['animation-delay']).toBe('0s !important');
    expect(reduced['animation-iteration-count']).toBe('1 !important');
    expect(reduced['transition-duration']).toBe('0.01ms !important');
    expect(reduced['transition-delay']).toBe('0s !important');
    expect(reduced['scroll-behavior']).toBe('auto !important');
  });
});

describe('legacy theme', () => {
  const componentSources = import.meta.glob<string>('../src/**/*.tsx', {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  it('is imported until the old components are gone', () => {
    expect(indexCss).toMatch(/@import\s+['"]\.\/legacy\.css['"]/);
  });

  it('still defines every CSS variable a component reads', () => {
    const defined = new Set<string>();
    for (const rule of [...rules, ...parseCssRules(legacyCss)]) {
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
