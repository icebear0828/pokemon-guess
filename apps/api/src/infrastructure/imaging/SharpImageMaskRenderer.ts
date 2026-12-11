import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import sharp, { type Sharp } from 'sharp';
import type { HardcoreTransform, RevealCircle, RevealRegions } from '@pokemon/shared';
import type {
  CacheInvalidationTarget,
  ImageMaskRendererPort,
  MaskRenderOptions,
  MaskRenderResult,
} from '../../domain/game/ports.js';

export const SILHOUETTE_RGB = {
  r: 15,
  g: 23,
  b: 42,
} as const;

export const DEFAULT_ALPHA_THRESHOLD = 16;

export interface OpaqueBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly opaqueCount: number;
  readonly hasOpaque: boolean;
}

export interface PixelCircle {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
}

export interface SharpImageMaskRendererOptions {
  readonly cacheDir: string;
  readonly maxMemoryEntries?: number;
}

interface CacheEntry {
  readonly buffer: Buffer;
  readonly slugTag: string;
  readonly assetKey: string;
  readonly etagTag: string;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

const TARGET_RATIO_LV3 = 0.25;
const TARGET_RATIO_LV4 = 0.5;
const MAX_SAMPLE_POINTS = 16000;
const BINARY_SEARCH_STEPS = 18;
const FEATHER_HALF_PX = 0.75;

function sanitizeTag(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'asset';
}

function deriveSlugTag(slug: string | undefined, assetKey: string): string {
  if (slug && slug.trim().length > 0) {
    return sanitizeTag(slug);
  }
  const base = basename(assetKey).replace(/\.[a-z0-9]+$/i, '');
  return sanitizeTag(base);
}

function deriveEtagTag(assetEtag: string): string {
  const clean = assetEtag.replace(/^W\//, '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (clean.length >= 6) {
    return clean.slice(0, 16).toLowerCase();
  }
  return createHash('sha256').update(assetEtag).digest('hex').slice(0, 16);
}

function seededUnitFloat(seed: string, step: number): number {
  const digest = createHash('sha256').update(`${seed}:${step}`).digest();
  const value = digest.readUInt32BE(0);
  return value / 0x100000000;
}

/**
 * Scans an RGBA pixel buffer for opaque body pixels (alpha > alphaThreshold)
 * and returns the minimal bounding box enclosing the Pokémon body.
 */
export function detectOpaqueBounds(
  rgba: Uint8Array,
  width: number,
  height: number,
  alphaThreshold = DEFAULT_ALPHA_THRESHOLD,
): OpaqueBounds {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let opaqueCount = 0;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      const alpha = rgba[(rowOffset + x) * 4 + 3] ?? 0;
      if (alpha > alphaThreshold) {
        opaqueCount += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (opaqueCount === 0) {
    return {
      minX: 0,
      minY: 0,
      maxX: Math.max(0, width - 1),
      maxY: Math.max(0, height - 1),
      opaqueCount: 0,
      hasOpaque: false,
    };
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    opaqueCount,
    hasOpaque: true,
  };
}

function collectOpaqueSamples(
  rgba: Uint8Array,
  width: number,
  height: number,
  bounds: OpaqueBounds,
  alphaThreshold: number,
): Point[] {
  if (!bounds.hasOpaque || bounds.opaqueCount === 0) {
    return [{ x: Math.floor(width / 2), y: Math.floor(height / 2) }];
  }

  const stride = Math.max(1, Math.floor(bounds.opaqueCount / MAX_SAMPLE_POINTS));
  const points: Point[] = [];
  let seen = 0;

  for (let y = bounds.minY; y <= bounds.maxY; y += 1) {
    const rowOffset = y * width;
    for (let x = bounds.minX; x <= bounds.maxX; x += 1) {
      const alpha = rgba[(rowOffset + x) * 4 + 3] ?? 0;
      if (alpha > alphaThreshold) {
        if (seen % stride === 0) {
          points.push({ x, y });
        }
        seen += 1;
      }
    }
  }

  return points;
}

function isInsideAnyCircle(x: number, y: number, circles: readonly PixelCircle[]): boolean {
  for (const c of circles) {
    const dx = x - c.cx;
    const dy = y - c.cy;
    if (dx * dx + dy * dy <= c.r * c.r) {
      return true;
    }
  }
  return false;
}

function measureCoverage(points: readonly Point[], circles: readonly PixelCircle[]): number {
  if (points.length === 0) {
    return 0;
  }
  let covered = 0;
  for (const p of points) {
    if (isInsideAnyCircle(p.x, p.y, circles)) {
      covered += 1;
    }
  }
  return covered / points.length;
}

function solveRadiusForTarget(
  points: readonly Point[],
  existingCircles: readonly PixelCircle[],
  center: Point,
  maxRadius: number,
  targetRatio: number,
): number {
  let lo = 1;
  let hi = maxRadius;

  for (let iter = 0; iter < BINARY_SEARCH_STEPS; iter += 1) {
    const mid = (lo + hi) / 2;
    const candidate: PixelCircle = { cx: center.x, cy: center.y, r: mid };
    const ratio = measureCoverage(points, [...existingCircles, candidate]);
    if (ratio < targetRatio) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return (lo + hi) / 2;
}

function toPixelCircles(
  normalized: readonly RevealCircle[],
  width: number,
  height: number,
): PixelCircle[] {
  const minDim = Math.min(width, height);
  return normalized.map((c) => ({
    cx: c.cx * width,
    cy: c.cy * height,
    r: c.r * minDim,
  }));
}

/**
 * Computes deterministic reveal circles for Lv3 (25%) and Lv4 (50%).
 * Lv4 ALWAYS contains all Lv3 circles as a strict monotonic superset.
 */
export function computeRevealCircles(
  rgba: Uint8Array,
  width: number,
  height: number,
  maskSeed: string,
  revealRegions?: RevealRegions | null,
): { readonly stage3: readonly PixelCircle[]; readonly stage4: readonly PixelCircle[] } {
  if (revealRegions && revealRegions.stage3.length > 0 && revealRegions.stage4.length > 0) {
    const stage3 = toPixelCircles(revealRegions.stage3, width, height);
    const stage4Extra = toPixelCircles(revealRegions.stage4, width, height);
    return {
      stage3,
      stage4: [...stage3, ...stage4Extra],
    };
  }

  const bounds = detectOpaqueBounds(rgba, width, height, DEFAULT_ALPHA_THRESHOLD);
  const samples = collectOpaqueSamples(rgba, width, height, bounds, DEFAULT_ALPHA_THRESHOLD);
  const bw = Math.max(1, bounds.maxX - bounds.minX);
  const bh = Math.max(1, bounds.maxY - bounds.minY);
  const diag = Math.hypot(bw, bh) + 2;

  const marginX = bw * 0.1;
  const marginY = bh * 0.1;
  const interior = samples.filter(
    (p) =>
      p.x >= bounds.minX + marginX &&
      p.x <= bounds.maxX - marginX &&
      p.y >= bounds.minY + marginY &&
      p.y <= bounds.maxY - marginY,
  );
  const pool1 = interior.length > 0 ? interior : samples;
  const idx1 = Math.floor(seededUnitFloat(`${maskSeed}:c1`, 1) * pool1.length) % pool1.length;
  const center1 = pool1[idx1] ?? samples[0]!;

  const r1 = solveRadiusForTarget(samples, [], center1, diag, TARGET_RATIO_LV3);
  const circle1: PixelCircle = { cx: center1.x, cy: center1.y, r: r1 };

  const uncovered = samples.filter((p) => !isInsideAnyCircle(p.x, p.y, [circle1]));
  const distinctUncovered = uncovered.filter(
    (p) => Math.hypot(p.x - center1.x, p.y - center1.y) >= r1 * 0.65,
  );
  const pool2 =
    distinctUncovered.length > 0
      ? distinctUncovered
      : uncovered.length > 0
        ? uncovered
        : samples;

  const idx2 = Math.floor(seededUnitFloat(`${maskSeed}:c2`, 2) * pool2.length) % pool2.length;
  const center2 = pool2[idx2] ?? center1;
  const r2 = solveRadiusForTarget(samples, [circle1], center2, diag, TARGET_RATIO_LV4);
  const circle2: PixelCircle = { cx: center2.x, cy: center2.y, r: r2 };

  return {
    stage3: [circle1],
    stage4: [circle1, circle2],
  };
}

function computePixelRevealWeight(x: number, y: number, circles: readonly PixelCircle[]): number {
  let maxWeight = 0;
  for (const c of circles) {
    const dist = Math.hypot(x - c.cx, y - c.cy);
    if (dist <= c.r - FEATHER_HALF_PX) {
      return 1;
    }
    if (dist < c.r + FEATHER_HALF_PX) {
      const w = (c.r + FEATHER_HALF_PX - dist) / (FEATHER_HALF_PX * 2);
      if (w > maxWeight) {
        maxWeight = w;
      }
    }
  }
  return maxWeight;
}

function renderMaskedRawBuffer(
  src: Uint8Array,
  width: number,
  height: number,
  circles: readonly PixelCircle[],
): Buffer {
  const out = Buffer.allocUnsafe(width * height * 4);
  const hasCircles = circles.length > 0;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      const idx = (rowOffset + x) * 4;
      const r = src[idx] ?? 0;
      const g = src[idx + 1] ?? 0;
      const b = src[idx + 2] ?? 0;
      const a = src[idx + 3] ?? 0;

      if (a === 0) {
        out[idx] = 0;
        out[idx + 1] = 0;
        out[idx + 2] = 0;
        out[idx + 3] = 0;
        continue;
      }

      const w = hasCircles ? computePixelRevealWeight(x, y, circles) : 0;
      if (w >= 1) {
        out[idx] = r;
        out[idx + 1] = g;
        out[idx + 2] = b;
        out[idx + 3] = a;
      } else if (w <= 0) {
        out[idx] = SILHOUETTE_RGB.r;
        out[idx + 1] = SILHOUETTE_RGB.g;
        out[idx + 2] = SILHOUETTE_RGB.b;
        out[idx + 3] = a;
      } else {
        out[idx] = Math.round(SILHOUETTE_RGB.r + (r - SILHOUETTE_RGB.r) * w);
        out[idx + 1] = Math.round(SILHOUETTE_RGB.g + (g - SILHOUETTE_RGB.g) * w);
        out[idx + 2] = Math.round(SILHOUETTE_RGB.b + (b - SILHOUETTE_RGB.b) * w);
        out[idx + 3] = a;
      }
    }
  }

  return out;
}

function applyHardcoreTransform(pipeline: Sharp, transform: HardcoreTransform): Sharp {
  switch (transform) {
    case 'flipX':
      return pipeline.flop();
    case 'rot90':
      return pipeline.rotate(90);
    case 'rot180':
      return pipeline.rotate(180);
    case 'rot270':
      return pipeline.rotate(270);
    case 'none':
      return pipeline;
  }
}

export class SharpImageMaskRenderer implements ImageMaskRendererPort {
  private readonly cacheDir: string;
  private readonly maxMemoryEntries: number;
  private readonly memoryCache = new Map<string, CacheEntry>();

  constructor(options: SharpImageMaskRendererOptions) {
    this.cacheDir = options.cacheDir;
    this.maxMemoryEntries = options.maxMemoryEntries ?? 256;
  }

  private buildCacheDescriptor(options: MaskRenderOptions): {
    cacheKey: string;
    fileName: string;
    slugTag: string;
    etagTag: string;
    effectiveTransform: HardcoreTransform;
  } {
    const effectiveTransform: HardcoreTransform =
      options.maskMode === 'reveal' ? 'none' : (options.transform ?? 'none');
    const slugTag = deriveSlugTag(options.slug, options.assetKey);
    const etagTag = deriveEtagTag(options.assetEtag);
    const regionsSignature = options.revealRegions
      ? JSON.stringify(options.revealRegions)
      : 'auto';

    const payload = [
      options.assetKey,
      options.assetEtag,
      options.maskMode,
      options.maskSeed,
      effectiveTransform,
      regionsSignature,
    ].join('|');
    const digest = createHash('sha256').update(payload).digest('hex').slice(0, 24);
    const cacheKey = `${slugTag}__${etagTag}__${digest}`;
    return {
      cacheKey,
      fileName: `${cacheKey}.png`,
      slugTag,
      etagTag,
      effectiveTransform,
    };
  }

  private getFromMemory(cacheKey: string): Buffer | null {
    const existing = this.memoryCache.get(cacheKey);
    if (!existing) {
      return null;
    }
    this.memoryCache.delete(cacheKey);
    this.memoryCache.set(cacheKey, existing);
    return existing.buffer;
  }

  private putInMemory(cacheKey: string, entry: CacheEntry): void {
    if (this.memoryCache.has(cacheKey)) {
      this.memoryCache.delete(cacheKey);
    }
    this.memoryCache.set(cacheKey, entry);

    while (this.memoryCache.size > this.maxMemoryEntries) {
      const oldestKey = this.memoryCache.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.memoryCache.delete(oldestKey);
    }
  }

  private async tryReadDiskCache(fileName: string): Promise<Buffer | null> {
    try {
      return await readFile(join(this.cacheDir, fileName));
    } catch {
      return null;
    }
  }

  private async writeDiskCache(fileName: string, buffer: Buffer): Promise<void> {
    await mkdir(this.cacheDir, { recursive: true });
    await writeFile(join(this.cacheDir, fileName), buffer);
  }

  async render(options: MaskRenderOptions): Promise<MaskRenderResult> {
    const desc = this.buildCacheDescriptor(options);

    const memHit = this.getFromMemory(desc.cacheKey);
    if (memHit) {
      return {
        buffer: memHit,
        contentType: 'image/png',
        cacheKey: desc.cacheKey,
        fromCache: true,
      };
    }

    const diskHit = await this.tryReadDiskCache(desc.fileName);
    if (diskHit) {
      this.putInMemory(desc.cacheKey, {
        buffer: diskHit,
        slugTag: desc.slugTag,
        assetKey: options.assetKey,
        etagTag: desc.etagTag,
      });
      return {
        buffer: diskHit,
        contentType: 'image/png',
        cacheKey: desc.cacheKey,
        fromCache: true,
      };
    }

    let outputBuffer: Buffer;
    if (options.maskMode === 'reveal') {
      outputBuffer = await sharp(options.sourceBuffer).ensureAlpha().png().toBuffer();
    } else {
      const { data, info } = await sharp(options.sourceBuffer)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      let circles: readonly PixelCircle[] = [];
      if (options.maskMode === 'reveal25' || options.maskMode === 'reveal50') {
        const computed = computeRevealCircles(
          data,
          info.width,
          info.height,
          options.maskSeed,
          options.revealRegions,
        );
        circles = options.maskMode === 'reveal25' ? computed.stage3 : computed.stage4;
      }

      const maskedRaw = renderMaskedRawBuffer(data, info.width, info.height, circles);
      const sharpInput = sharp(maskedRaw, {
        raw: { width: info.width, height: info.height, channels: 4 },
      });
      outputBuffer = await applyHardcoreTransform(sharpInput, desc.effectiveTransform)
        .png({ compressionLevel: 6 })
        .toBuffer();
    }

    this.putInMemory(desc.cacheKey, {
      buffer: outputBuffer,
      slugTag: desc.slugTag,
      assetKey: options.assetKey,
      etagTag: desc.etagTag,
    });
    await this.writeDiskCache(desc.fileName, outputBuffer);

    return {
      buffer: outputBuffer,
      contentType: 'image/png',
      cacheKey: desc.cacheKey,
      fromCache: false,
    };
  }

  async invalidateForAsset(target: CacheInvalidationTarget): Promise<number> {
    const slugTag = target.slug ? sanitizeTag(target.slug) : undefined;
    const etagTag = target.assetEtag ? deriveEtagTag(target.assetEtag) : undefined;
    const assetKey = target.assetKey;

    if (!slugTag && !etagTag && !assetKey) {
      return 0;
    }

    let removed = 0;

    for (const [key, entry] of this.memoryCache.entries()) {
      const matchSlug = slugTag !== undefined && entry.slugTag === slugTag;
      const matchEtag = etagTag !== undefined && entry.etagTag === etagTag;
      const matchAssetKey = assetKey !== undefined && entry.assetKey === assetKey;
      if (matchSlug || matchEtag || matchAssetKey) {
        this.memoryCache.delete(key);
        removed += 1;
      }
    }

    let files: string[];
    try {
      files = await readdir(this.cacheDir);
    } catch {
      return removed;
    }

    const diskDeletes: Promise<void>[] = [];
    for (const file of files) {
      if (!file.endsWith('.png')) {
        continue;
      }
      const matchSlug = slugTag !== undefined && file.startsWith(`${slugTag}__`);
      const matchEtag = etagTag !== undefined && file.includes(`__${etagTag}__`);
      if (matchSlug || matchEtag) {
        removed += 1;
        diskDeletes.push(
          unlink(join(this.cacheDir, file)).catch(() => {
            // Ignore race if file was already removed
          }),
        );
      }
    }

    await Promise.all(diskDeletes);
    return removed;
  }
}
