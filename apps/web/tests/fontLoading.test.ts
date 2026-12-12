import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import mainSource from '../src/main.tsx?raw';
import fontsModule from '../src/shared/theme/fonts.ts?raw';
import {
  PRELOADED_FONTS,
  fontAssetFileName,
  fontPreloadTags,
  shouldInlineAsset,
  type BundleEntry,
} from '../vite-plugins/fontAssets';

// 设计规范 · 布局与无障碍 §05: self-hosted, Latin-only cuts for the two small families.
const FONT_ENTRY_POINTS = [
  '@fontsource-variable/noto-serif-sc/wght.css',
  '@fontsource-variable/noto-sans-sc/wght.css',
  '@fontsource/ibm-plex-mono/latin-400.css',
  '@fontsource/ibm-plex-mono/latin-500.css',
  '@fontsource/instrument-serif/latin-400.css',
  '@fontsource/instrument-serif/latin-400-italic.css',
];

describe('self-hosted fonts', () => {
  it('loads only the families and cuts in the spec', () => {
    const imports = [...fontsModule.matchAll(/^import\s+['"]([^'"]+)['"];?$/gm)].map((m) => m[1]);
    expect([...imports].sort()).toEqual([...FONT_ENTRY_POINTS].sort());
  });

  it('is loaded by the app entry', () => {
    expect(mainSource).toMatch(/^import\s+['"]\.\/shared\/theme\/fonts['"];?$/m);
  });

  it('preloads only the two small Latin files, both of which are loaded', () => {
    expect(PRELOADED_FONTS).toEqual(['ibm-plex-mono-latin-400-normal', 'instrument-serif-latin-400-normal']);
    for (const font of PRELOADED_FONTS) {
      const [, family, weight] = /^(.+)-latin-(\d+)-normal$/.exec(font) ?? [];
      expect(FONT_ENTRY_POINTS).toContain(`@fontsource/${family}/latin-${weight}.css`);
    }
  });

  it('never points at Google Fonts', () => {
    const sources = import.meta.glob<string>('../src/**/*.{ts,tsx,css}', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    for (const [file, text] of [['index.html', indexHtml], ...Object.entries(sources)]) {
      expect(text, file).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    }
  });
});

describe('font asset build rules', () => {
  it('puts font files under assets/fonts and everything else in assets', () => {
    expect(fontAssetFileName({ names: ['noto-sans-sc-4-wght-normal.woff2'] })).toBe(
      'assets/fonts/[name]-[hash][extname]',
    );
    expect(fontAssetFileName({ names: ['ibm-plex-mono-latin-400-normal.woff'] })).toBe(
      'assets/fonts/[name]-[hash][extname]',
    );
    expect(fontAssetFileName({ names: ['lens.png'] })).toBe('assets/[name]-[hash][extname]');
    expect(fontAssetFileName({ names: [] })).toBe('assets/[name]-[hash][extname]');
  });

  it('never inlines a font into the CSS', () => {
    expect(shouldInlineAsset('/x/files/noto-sans-sc-119-wght-normal.woff2')).toBe(false);
    expect(shouldInlineAsset('/x/files/ibm-plex-mono-latin-400-normal.woff')).toBe(false);
    expect(shouldInlineAsset('/x/icon.svg')).toBeUndefined();
  });
});

describe('fontPreloadTags', () => {
  const asset = (fileName: string, name: string): BundleEntry => ({ type: 'asset', fileName, names: [name] });
  const bundle: Record<string, BundleEntry> = {
    a: asset('assets/fonts/ibm-plex-mono-latin-400-normal-B1c2D3e4.woff2', 'ibm-plex-mono-latin-400-normal.woff2'),
    b: asset('assets/fonts/ibm-plex-mono-latin-400-normal-Zz9_x8.woff', 'ibm-plex-mono-latin-400-normal.woff'),
    c: asset('assets/fonts/instrument-serif-latin-400-normal-Q-w2e3.woff2', 'instrument-serif-latin-400-normal.woff2'),
    d: asset('assets/fonts/instrument-serif-latin-400-italic-K9j8.woff2', 'instrument-serif-latin-400-italic.woff2'),
    e: { type: 'chunk', fileName: 'assets/index-abc123.js' },
  };

  it('links the hashed woff2 of each preloaded font, at the site base', () => {
    expect(fontPreloadTags(bundle, PRELOADED_FONTS, '/')).toEqual([
      {
        tag: 'link',
        attrs: {
          rel: 'preload',
          href: '/assets/fonts/ibm-plex-mono-latin-400-normal-B1c2D3e4.woff2',
          as: 'font',
          type: 'font/woff2',
          crossorigin: true,
        },
        injectTo: 'head',
      },
      {
        tag: 'link',
        attrs: {
          rel: 'preload',
          href: '/assets/fonts/instrument-serif-latin-400-normal-Q-w2e3.woff2',
          as: 'font',
          type: 'font/woff2',
          crossorigin: true,
        },
        injectTo: 'head',
      },
    ]);
    expect(fontPreloadTags(bundle, ['instrument-serif-latin-400-normal'], '/guess/')[0]?.attrs?.href).toBe(
      '/guess/assets/fonts/instrument-serif-latin-400-normal-Q-w2e3.woff2',
    );
  });

  it('fails the build when a preloaded font is missing instead of silently dropping it', () => {
    expect(() => fontPreloadTags(bundle, ['ibm-plex-mono-latin-500-normal'], '/')).toThrow(
      /ibm-plex-mono-latin-500-normal/,
    );
  });
});
