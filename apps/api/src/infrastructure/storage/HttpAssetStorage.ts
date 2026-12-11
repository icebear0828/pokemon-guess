import type {
  AssetContentType,
  AssetObject,
  AssetPutResult,
  AssetStoragePort,
} from '../../domain/catalog/ports.js';
import { computeAssetEtag, inferContentTypeFromKey, normalizeAssetKey } from './assetUtils.js';

export interface HttpAssetStorageOptions {
  readonly baseUrl: string;
  readonly fetchImpl?: typeof fetch;
}

/**
 * Read-only HTTP/CDN AssetStoragePort adapter for remote image gateways or static CDNs.
 */
export class HttpAssetStorage implements AssetStoragePort {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: HttpAssetStorageOptions) {
    const trimmed = options.baseUrl.replace(/\/+$/, '');
    if (trimmed.length === 0) {
      throw new Error('HttpAssetStorage requires a non-empty baseUrl');
    }
    this.baseUrl = trimmed;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private buildUrl(assetKey: string): string {
    const normalizedKey = normalizeAssetKey(assetKey);
    return `${this.baseUrl}/${normalizedKey}`;
  }

  async get(assetKey: string): Promise<AssetObject | null> {
    const url = this.buildUrl(assetKey);
    const response = await this.fetchImpl(url);
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`HTTP asset fetch failed (${response.status}) for ${assetKey}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const remoteEtag = response.headers.get('etag')?.replace(/^W\//, '').replace(/^"|"$/g, '');
    return {
      buffer,
      etag: remoteEtag && remoteEtag.length > 0 ? remoteEtag : computeAssetEtag(buffer),
      contentType: inferContentTypeFromKey(assetKey, buffer),
    };
  }

  async put(
    _assetKey: string,
    _data: Buffer,
    _contentType: AssetContentType,
  ): Promise<AssetPutResult> {
    throw new Error('HttpAssetStorage is read-only; use local or s3 storage for writes');
  }

  async delete(_assetKey: string): Promise<void> {
    throw new Error('HttpAssetStorage is read-only; use local or s3 storage for deletes');
  }

  async exists(assetKey: string): Promise<boolean> {
    const url = this.buildUrl(assetKey);
    const response = await this.fetchImpl(url, { method: 'HEAD' });
    return response.ok;
  }
}
