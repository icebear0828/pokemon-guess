import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AssetContentType,
  AssetObject,
  AssetPutResult,
  AssetStoragePort,
} from '../../domain/catalog/ports.js';
import { computeAssetEtag, inferContentTypeFromKey, normalizeAssetKey } from './assetUtils.js';

function isNodeErrorWithCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === code
  );
}

export class LocalFsAssetStorage implements AssetStoragePort {
  private readonly resolvedBaseDir: string;

  constructor(baseDir: string) {
    this.resolvedBaseDir = path.resolve(baseDir);
  }

  public getBaseDir(): string {
    return this.resolvedBaseDir;
  }

  private resolveSafePath(assetKey: string): { normalizedKey: string; fullPath: string } {
    const normalizedKey = normalizeAssetKey(assetKey);
    const fullPath = path.resolve(this.resolvedBaseDir, normalizedKey);
    const relative = path.relative(this.resolvedBaseDir, fullPath);

    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error(`Asset path escapes base directory: "${assetKey}"`);
    }

    return { normalizedKey, fullPath };
  }

  async get(assetKey: string): Promise<AssetObject | null> {
    const { normalizedKey, fullPath } = this.resolveSafePath(assetKey);
    try {
      const buffer = await fs.readFile(fullPath);
      return {
        buffer,
        etag: computeAssetEtag(buffer),
        contentType: inferContentTypeFromKey(normalizedKey, buffer),
      };
    } catch (error) {
      if (isNodeErrorWithCode(error, 'ENOENT')) {
        return null;
      }
      throw error;
    }
  }

  async put(
    assetKey: string,
    data: Buffer,
    _contentType: AssetContentType,
  ): Promise<AssetPutResult> {
    const { normalizedKey, fullPath } = this.resolveSafePath(assetKey);
    const parentDir = path.dirname(fullPath);
    await fs.mkdir(parentDir, { recursive: true });

    const tempPath = `${fullPath}.${randomBytes(6).toString('hex')}.tmp`;
    try {
      await fs.writeFile(tempPath, data);
      await fs.rename(tempPath, fullPath);
    } catch (error) {
      await fs.rm(tempPath, { force: true }).catch(() => undefined);
      throw error;
    }

    return {
      assetKey: normalizedKey,
      etag: computeAssetEtag(data),
    };
  }

  async delete(assetKey: string): Promise<void> {
    const { fullPath } = this.resolveSafePath(assetKey);
    try {
      await fs.unlink(fullPath);
    } catch (error) {
      if (isNodeErrorWithCode(error, 'ENOENT')) {
        return;
      }
      throw error;
    }
  }

  async exists(assetKey: string): Promise<boolean> {
    const { fullPath } = this.resolveSafePath(assetKey);
    try {
      await fs.access(fullPath);
      return true;
    } catch (error) {
      if (isNodeErrorWithCode(error, 'ENOENT')) {
        return false;
      }
      throw error;
    }
  }
}
