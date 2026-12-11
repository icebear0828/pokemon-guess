import fs from 'node:fs/promises';
import path from 'node:path';
import { ImportPackManifestSchema, type ImportPackManifest } from '@pokemon/shared';
import type { PackSourcePort } from '../../domain/catalog/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';

function resolvePackImagePath(resolvedPackDir: string, assetFile: string): string {
  if (assetFile.includes('\0') || assetFile.includes('\\') || path.isAbsolute(assetFile)) {
    throw new DomainError('VALIDATION', 'INVALID_ASSET_FILE', `Invalid assetFile path: "${assetFile}"`);
  }
  const segments = assetFile.split('/');
  if (segments.some((seg) => seg.length === 0 || seg === '.' || seg === '..')) {
    throw new DomainError(
      'VALIDATION',
      'UNSAFE_ASSET_PATH',
      `Unsafe assetFile path traversal: "${assetFile}"`,
    );
  }

  const imagesRoot = path.resolve(resolvedPackDir, 'images');
  const candidate = assetFile.startsWith('images/')
    ? path.resolve(resolvedPackDir, assetFile)
    : path.resolve(imagesRoot, assetFile);

  const relativeToImages = path.relative(imagesRoot, candidate);
  if (relativeToImages.startsWith('..') || path.isAbsolute(relativeToImages)) {
    throw new DomainError(
      'VALIDATION',
      'UNSAFE_ASSET_PATH',
      `assetFile must reside inside pack images/ directory: "${assetFile}"`,
    );
  }

  return candidate;
}

export class FsPackSource implements PackSourcePort {
  async readManifest(packDir: string): Promise<ImportPackManifest> {
    const resolvedPackDir = path.resolve(packDir);
    const manifestPath = path.join(resolvedPackDir, 'manifest.json');

    let manifestRaw: string;
    try {
      manifestRaw = await fs.readFile(manifestPath, 'utf8');
    } catch (error) {
      throw new DomainError(
        'NOT_FOUND',
        'MANIFEST_NOT_FOUND',
        `Failed to read manifest at ${manifestPath}: ${String(error)}`,
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(manifestRaw);
    } catch (error) {
      throw new DomainError(
        'VALIDATION',
        'MANIFEST_INVALID_JSON',
        `Manifest is not valid JSON (${manifestPath}): ${String(error)}`,
      );
    }

    return ImportPackManifestSchema.parse(parsedJson);
  }

  async readImageFile(packDir: string, assetFile: string): Promise<Buffer> {
    const resolvedPackDir = path.resolve(packDir);
    const sourcePath = resolvePackImagePath(resolvedPackDir, assetFile);

    try {
      return await fs.readFile(sourcePath);
    } catch (error) {
      throw new DomainError(
        'NOT_FOUND',
        'PACK_IMAGE_NOT_FOUND',
        `Missing image file "${assetFile}" in pack: ${String(error)}`,
      );
    }
  }
}
