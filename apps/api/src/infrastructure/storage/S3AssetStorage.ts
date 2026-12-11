import type {
  AssetContentType,
  AssetObject,
  AssetPutResult,
  AssetStoragePort,
} from '../../domain/catalog/ports.js';
import { normalizeAssetKey } from './assetUtils.js';

export interface S3AssetStorageOptions {
  readonly bucket: string;
  readonly region?: string;
  readonly endpoint?: string;
}

/**
 * S3 / Cloudflare R2 / Aliyun OSS AssetStoragePort extension point.
 * Validates configuration eagerly and reserves the adapter contract so cloud object
 * storage migration requires zero changes in domain or application layers.
 */
export class S3AssetStorage implements AssetStoragePort {
  public readonly bucket: string;
  public readonly region: string;
  public readonly endpoint?: string;

  constructor(options: S3AssetStorageOptions) {
    if (options.bucket.trim().length === 0) {
      throw new Error('S3AssetStorage requires a non-empty bucket');
    }
    this.bucket = options.bucket.trim();
    this.region = options.region?.trim() || 'auto';
    this.endpoint = options.endpoint;
  }

  private notConfiguredError(method: string): Error {
    return new Error(
      `S3AssetStorage.${method}() is an extension placeholder for bucket "${this.bucket}" (${this.region}); wire @aws-sdk/client-s3 to enable cloud object storage`,
    );
  }

  async get(assetKey: string): Promise<AssetObject | null> {
    normalizeAssetKey(assetKey);
    throw this.notConfiguredError('get');
  }

  async put(
    assetKey: string,
    _data: Buffer,
    _contentType: AssetContentType,
  ): Promise<AssetPutResult> {
    normalizeAssetKey(assetKey);
    throw this.notConfiguredError('put');
  }

  async delete(assetKey: string): Promise<void> {
    normalizeAssetKey(assetKey);
    throw this.notConfiguredError('delete');
  }

  async exists(assetKey: string): Promise<boolean> {
    normalizeAssetKey(assetKey);
    throw this.notConfiguredError('exists');
  }
}
