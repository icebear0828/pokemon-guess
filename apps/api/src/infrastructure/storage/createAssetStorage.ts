import type { AssetStoragePort } from '../../domain/catalog/ports.js';
import { HttpAssetStorage } from './HttpAssetStorage.js';
import { LocalFsAssetStorage } from './LocalFsAssetStorage.js';
import { S3AssetStorage } from './S3AssetStorage.js';

export interface AssetStorageConfig {
  readonly provider: 'local' | 's3' | 'http';
  readonly assetsDir: string;
  readonly s3Bucket?: string;
  readonly s3Region?: string;
  readonly s3Endpoint?: string;
  readonly httpBaseUrl?: string;
}

export function createAssetStorage(config: AssetStorageConfig): AssetStoragePort {
  switch (config.provider) {
    case 'local':
      return new LocalFsAssetStorage(config.assetsDir);
    case 'http': {
      if (!config.httpBaseUrl) {
        throw new Error('ASSET_HTTP_BASE_URL is required when ASSET_PROVIDER=http');
      }
      return new HttpAssetStorage({ baseUrl: config.httpBaseUrl });
    }
    case 's3': {
      if (!config.s3Bucket) {
        throw new Error('ASSET_S3_BUCKET is required when ASSET_PROVIDER=s3');
      }
      return new S3AssetStorage({
        bucket: config.s3Bucket,
        region: config.s3Region,
        endpoint: config.s3Endpoint,
      });
    }
  }
}
