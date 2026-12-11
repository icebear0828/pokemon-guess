import { createHash } from 'node:crypto';
import path from 'node:path';
import type { AssetContentType } from '../../domain/catalog/ports.js';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function detectImageContentType(buffer: Buffer): AssetContentType | null {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_MAGIC)) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function inferContentTypeFromKey(assetKey: string, buffer?: Buffer): AssetContentType {
  if (buffer !== undefined) {
    const detected = detectImageContentType(buffer);
    if (detected !== null) {
      return detected;
    }
  }
  const ext = path.extname(assetKey).toLowerCase();
  if (ext === '.webp') {
    return 'image/webp';
  }
  return 'image/png';
}

export function computeAssetEtag(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex').slice(0, 32);
}

/**
 * Validates and normalizes an asset key (POSIX-style relative path without
 * leading slash, backslashes, null bytes, or parent directory segments).
 */
export function normalizeAssetKey(assetKey: string): string {
  if (assetKey.length === 0 || assetKey.includes('\0') || assetKey.includes('\\')) {
    throw new Error(`Invalid asset key: "${assetKey}"`);
  }
  if (assetKey.startsWith('/')) {
    throw new Error(`Asset key must be relative: "${assetKey}"`);
  }

  const segments = assetKey.split('/');
  for (const segment of segments) {
    if (segment.length === 0 || segment === '.' || segment === '..') {
      throw new Error(`Unsafe asset key segment in "${assetKey}"`);
    }
  }

  return segments.join('/');
}
