import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RevealRegions } from '@pokemon/shared';
import {
  detectOpaqueBounds,
  SharpImageMaskRenderer,
  SILHOUETTE_RGB,
} from '../../src/infrastructure/imaging/index.js';

async function createSyntheticPokemonPng(width = 200, height = 200): Promise<Buffer> {
  const channels = 4;
  const raw = Buffer.alloc(width * height * channels, 0);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx1 = (x - 120) / 45;
      const dy1 = (y - 110) / 55;
      const inBody = dx1 * dx1 + dy1 * dy1 <= 1;
      const inEar = x >= 88 && x <= 104 && y >= 32 && y <= 72;

      if (inBody || inEar) {
        const idx = (y * width + x) * channels;
        raw[idx] = 245;
        raw[idx + 1] = 200;
        raw[idx + 2] = 40;
        raw[idx + 3] = 255;
      }
    }
  }

  return sharp(raw, { raw: { width, height, channels } }).png().toBuffer();
}

interface DecodedImage {
  data: Uint8Array;
  width: number;
  height: number;
}

async function decodeRgba(png: Buffer): Promise<DecodedImage> {
  const { data, info } = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function isSilhouetteColor(r: number, g: number, b: number, tolerance = 3): boolean {
  return (
    Math.abs(r - SILHOUETTE_RGB.r) <= tolerance &&
    Math.abs(g - SILHOUETTE_RGB.g) <= tolerance &&
    Math.abs(b - SILHOUETTE_RGB.b) <= tolerance
  );
}

function isOriginalColor(
  r: number,
  g: number,
  b: number,
  origR: number,
  origG: number,
  origB: number,
  tolerance = 3,
): boolean {
  return (
    Math.abs(r - origR) <= tolerance &&
    Math.abs(g - origG) <= tolerance &&
    Math.abs(b - origB) <= tolerance
  );
}

describe('SharpImageMaskRenderer', () => {
  let tempCacheDir: string;
  let renderer: SharpImageMaskRenderer;
  let samplePng: Buffer;

  beforeEach(async () => {
    tempCacheDir = await mkdtemp(join(tmpdir(), 'pokemon-mask-ddd-'));
    renderer = new SharpImageMaskRenderer({ cacheDir: tempCacheDir, maxMemoryEntries: 32 });
    samplePng = await createSyntheticPokemonPng();
  });

  afterEach(async () => {
    await rm(tempCacheDir, { recursive: true, force: true });
  });

  it('detects accurate opaque bounding box ignoring transparent margins', async () => {
    const decoded = await decodeRgba(samplePng);
    const bounds = detectOpaqueBounds(decoded.data, decoded.width, decoded.height);

    expect(bounds.minX).toBe(75);
    expect(bounds.maxX).toBe(165);
    expect(bounds.minY).toBe(32);
    expect(bounds.maxY).toBe(165);
    expect(bounds.opaqueCount).toBeGreaterThan(7000);
  });

  it('renders pure #0F172A silhouette preserving original alpha channel', async () => {
    const orig = await decodeRgba(samplePng);
    const result = await renderer.render({
      slug: 'pikachu',
      assetKey: 'base/pikachu.png',
      assetEtag: 'etag-1',
      sourceBuffer: samplePng,
      maskMode: 'silhouette',
      maskSeed: 'seed-1',
    });

    expect(result.contentType).toBe('image/png');
    expect(result.fromCache).toBe(false);

    const sil = await decodeRgba(result.buffer);
    let opaqueChecked = 0;
    for (let i = 0; i < orig.data.length; i += 4) {
      const origA = orig.data[i + 3]!;
      expect(sil.data[i + 3]!).toBe(origA);
      if (origA > 16) {
        opaqueChecked += 1;
        expect(isSilhouetteColor(sil.data[i]!, sil.data[i + 1]!, sil.data[i + 2]!)).toBe(true);
      }
    }
    expect(opaqueChecked).toBeGreaterThan(7000);
  });

  it('renders Lv3 (~25%) and Lv4 (~50%) as STRICT monotonic supersets inside opaque body', async () => {
    const orig = await decodeRgba(samplePng);

    for (const seed of ['seed-alpha', 'seed-beta', 'seed-gamma', 'daily-2026-12-11']) {
      const res25 = await renderer.render({
        slug: 'pikachu',
        assetKey: 'base/pikachu.png',
        assetEtag: 'etag-mono',
        sourceBuffer: samplePng,
        maskMode: 'reveal25',
        maskSeed: seed,
      });

      const res50 = await renderer.render({
        slug: 'pikachu',
        assetKey: 'base/pikachu.png',
        assetEtag: 'etag-mono',
        sourceBuffer: samplePng,
        maskMode: 'reveal50',
        maskSeed: seed,
      });

      const img25 = await decodeRgba(res25.buffer);
      const img50 = await decodeRgba(res50.buffer);

      let opaquePixels = 0;
      let revealed25 = 0;
      let revealed50 = 0;
      let monotonicViolations = 0;

      for (let i = 0; i < orig.data.length; i += 4) {
        if (orig.data[i + 3]! <= 16) {
          continue;
        }
        opaquePixels += 1;
        const r25 = isOriginalColor(
          img25.data[i]!,
          img25.data[i + 1]!,
          img25.data[i + 2]!,
          orig.data[i]!,
          orig.data[i + 1]!,
          orig.data[i + 2]!,
        );
        const r50 = isOriginalColor(
          img50.data[i]!,
          img50.data[i + 1]!,
          img50.data[i + 2]!,
          orig.data[i]!,
          orig.data[i + 1]!,
          orig.data[i + 2]!,
        );

        if (r25) {
          revealed25 += 1;
          if (!r50) {
            monotonicViolations += 1;
          }
        }
        if (r50) {
          revealed50 += 1;
        }
      }

      const ratio25 = revealed25 / opaquePixels;
      const ratio50 = revealed50 / opaquePixels;

      expect(monotonicViolations).toBe(0);
      expect(ratio25).toBeGreaterThanOrEqual(0.2);
      expect(ratio25).toBeLessThanOrEqual(0.3);
      expect(ratio50).toBeGreaterThanOrEqual(0.45);
      expect(ratio50).toBeLessThanOrEqual(0.57);
      expect(ratio50).toBeGreaterThan(ratio25 + 0.15);
    }
  });

  it('honors custom revealRegions, applies/strips hardcore transforms, and invalidates LRU+disk caches', async () => {
    const orig = await decodeRgba(samplePng);
    const customRegions: RevealRegions = {
      stage3: [{ cx: 0.48, cy: 0.25, r: 0.1 }],
      stage4: [{ cx: 0.6, cy: 0.65, r: 0.12 }],
    };

    const res3 = await renderer.render({
      slug: 'pikachu',
      assetKey: 'base/pikachu.png',
      assetEtag: 'etag-custom',
      sourceBuffer: samplePng,
      maskMode: 'reveal25',
      maskSeed: 'ignored',
      revealRegions: customRegions,
    });
    const res4 = await renderer.render({
      slug: 'pikachu',
      assetKey: 'base/pikachu.png',
      assetEtag: 'etag-custom',
      sourceBuffer: samplePng,
      maskMode: 'reveal50',
      maskSeed: 'ignored',
      revealRegions: customRegions,
    });

    const img3 = await decodeRgba(res3.buffer);
    const img4 = await decodeRgba(res4.buffer);
    const earIdx = (50 * orig.width + 96) * 4;
    const bodyIdx = (130 * orig.width + 120) * 4;

    expect(isOriginalColor(img3.data[earIdx]!, img3.data[earIdx + 1]!, img3.data[earIdx + 2]!, 245, 200, 40)).toBe(true);
    expect(isOriginalColor(img4.data[earIdx]!, img4.data[earIdx + 1]!, img4.data[earIdx + 2]!, 245, 200, 40)).toBe(true);
    expect(isSilhouetteColor(img3.data[bodyIdx]!, img3.data[bodyIdx + 1]!, img3.data[bodyIdx + 2]!)).toBe(true);
    expect(isOriginalColor(img4.data[bodyIdx]!, img4.data[bodyIdx + 1]!, img4.data[bodyIdx + 2]!, 245, 200, 40)).toBe(true);

    const silFlip = await renderer.render({
      slug: 'pikachu',
      assetKey: 'base/pikachu.png',
      assetEtag: 'etag-hc',
      sourceBuffer: samplePng,
      maskMode: 'silhouette',
      maskSeed: 'seed-hc',
      transform: 'flipX',
    });
    const silNone = await renderer.render({
      slug: 'pikachu',
      assetKey: 'base/pikachu.png',
      assetEtag: 'etag-hc',
      sourceBuffer: samplePng,
      maskMode: 'silhouette',
      maskSeed: 'seed-hc',
      transform: 'none',
    });
    expect(silFlip.buffer.equals(silNone.buffer)).toBe(false);

    const reveal = await renderer.render({
      slug: 'pikachu',
      assetKey: 'base/pikachu.png',
      assetEtag: 'etag-hc',
      sourceBuffer: samplePng,
      maskMode: 'reveal',
      maskSeed: 'seed-hc',
      transform: 'flipX',
    });
    const revealImg = await decodeRgba(reveal.buffer);
    expect(isOriginalColor(revealImg.data[earIdx]!, revealImg.data[earIdx + 1]!, revealImg.data[earIdx + 2]!, 245, 200, 40)).toBe(true);

    // Disk cache hit on a fresh renderer instance + invalidation
    const freshRenderer = new SharpImageMaskRenderer({ cacheDir: tempCacheDir });
    const fromDisk = await freshRenderer.render({
      slug: 'pikachu',
      assetKey: 'base/pikachu.png',
      assetEtag: 'etag-hc',
      sourceBuffer: samplePng,
      maskMode: 'silhouette',
      maskSeed: 'seed-hc',
      transform: 'none',
    });
    expect(fromDisk.fromCache).toBe(true);

    const removed = await renderer.invalidateForAsset({ slug: 'pikachu' });
    expect(removed).toBeGreaterThan(0);
    expect(await readdir(tempCacheDir)).toEqual([]);
  });
});
