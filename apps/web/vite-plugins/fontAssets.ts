import type { HtmlTagDescriptor, Plugin } from 'vite';

/**
 * Latin cuts small enough to preload (≈30–40 KB each), so numbers and scores render
 * in their real face on the first paint. CJK slices are never preloaded: the
 * browser picks them by unicode-range once it knows which characters are on screen.
 */
export const PRELOADED_FONTS: readonly string[] = [
  'ibm-plex-mono-latin-400-normal',
  'instrument-serif-latin-400-normal',
];

const FONT_FILE = /\.(woff2?|ttf|otf)$/i;

/** The parts of a Rolldown bundle entry this plugin reads. */
export interface BundleEntry {
  readonly type: 'asset' | 'chunk';
  readonly fileName: string;
  readonly names?: readonly string[];
}

/** Fonts go to assets/fonts/, which the server caches as immutable; everything else to assets/. */
export function fontAssetFileName(asset: { readonly names: readonly string[] }): string {
  return asset.names.some((name) => FONT_FILE.test(name))
    ? 'assets/fonts/[name]-[hash][extname]'
    : 'assets/[name]-[hash][extname]';
}

/** Never inline a font into the CSS as a data: URL; other assets keep Vite's default limit. */
export function shouldInlineAsset(filePath: string): boolean | undefined {
  return FONT_FILE.test(filePath) ? false : undefined;
}

export function fontPreloadTags(
  bundle: Readonly<Record<string, BundleEntry>>,
  fonts: readonly string[],
  base: string,
): HtmlTagDescriptor[] {
  const woff2Assets = Object.values(bundle).filter(
    (entry) => entry.type === 'asset' && entry.fileName.endsWith('.woff2'),
  );
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return fonts.map((font) => {
    const match = woff2Assets.find((entry) => entry.names?.includes(`${font}.woff2`));
    if (!match) {
      throw new Error(
        `[font-assets] ${font}.woff2 is not in the bundle. Update PRELOADED_FONTS or the imports in src/shared/theme/fonts.ts.`,
      );
    }
    return {
      tag: 'link',
      attrs: {
        rel: 'preload',
        href: `${prefix}${match.fileName}`,
        as: 'font',
        type: 'font/woff2',
        crossorigin: true,
      },
      injectTo: 'head',
    };
  });
}

/** Build rules for self-hosted fonts plus the <link rel="preload"> tags for PRELOADED_FONTS. */
export function fontAssets(): Plugin {
  let base = '/';
  return {
    name: 'pokemon:font-assets',
    config() {
      return {
        build: {
          assetsInlineLimit: shouldInlineAsset,
          rolldownOptions: { output: { assetFileNames: fontAssetFileName } },
        },
      };
    },
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        // The dev server has no bundle; fonts load from node_modules and need no preload there.
        return ctx.bundle ? fontPreloadTags(ctx.bundle, PRELOADED_FONTS, base) : undefined;
      },
    },
  };
}
