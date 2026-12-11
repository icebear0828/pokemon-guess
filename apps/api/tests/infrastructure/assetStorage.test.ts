import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createAssetStorage,
  detectImageContentType,
  HttpAssetStorage,
  LocalFsAssetStorage,
  S3AssetStorage,
} from '../../src/infrastructure/storage/index.js';

const PNG_SAMPLE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const PNG_SAMPLE_2 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02, 0x03, 0x04,
]);
const WEBP_SAMPLE = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

describe('AssetStorage adapters', () => {
  it('detects PNG and WebP magic headers accurately', () => {
    expect(detectImageContentType(PNG_SAMPLE)).toBe('image/png');
    expect(detectImageContentType(WEBP_SAMPLE)).toBe('image/webp');
    expect(detectImageContentType(Buffer.from('not an image'))).toBeNull();
  });

  it('supports put, get, exists, overwrite, and idempotent delete on LocalFsAssetStorage', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pokemon-assets-ddd-'));
    tempDirs.push(dir);
    const storage = new LocalFsAssetStorage(dir);

    expect(await storage.exists('base/pikachu.png')).toBe(false);
    expect(await storage.get('base/pikachu.png')).toBeNull();

    const put1 = await storage.put('base/pikachu.png', PNG_SAMPLE, 'image/png');
    expect(put1.assetKey).toBe('base/pikachu.png');
    expect(put1.etag.length).toBeGreaterThan(8);
    expect(await storage.exists('base/pikachu.png')).toBe(true);

    const got1 = await storage.get('base/pikachu.png');
    expect(got1).not.toBeNull();
    expect(got1?.buffer.equals(PNG_SAMPLE)).toBe(true);
    expect(got1?.etag).toBe(put1.etag);
    expect(got1?.contentType).toBe('image/png');

    const put2 = await storage.put('base/pikachu.png', PNG_SAMPLE_2, 'image/png');
    expect(put2.etag).not.toBe(put1.etag);

    await storage.put('custom/mewtwo-abc.webp', WEBP_SAMPLE, 'image/webp');
    const gotWebp = await storage.get('custom/mewtwo-abc.webp');
    expect(gotWebp?.contentType).toBe('image/webp');
    expect(gotWebp?.buffer.equals(WEBP_SAMPLE)).toBe(true);

    await storage.delete('base/pikachu.png');
    expect(await storage.exists('base/pikachu.png')).toBe(false);
    await expect(storage.delete('base/pikachu.png')).resolves.toBeUndefined();
  });

  it('blocks path traversal attempts in assetKey', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pokemon-assets-sec-'));
    tempDirs.push(dir);
    const storage = new LocalFsAssetStorage(dir);

    for (const badKey of ['../escape.png', '/etc/passwd', 'base/../../evil.png', 'a\0b.png', '']) {
      await expect(storage.get(badKey)).rejects.toThrow();
      await expect(storage.put(badKey, PNG_SAMPLE, 'image/png')).rejects.toThrow();
      await expect(storage.delete(badKey)).rejects.toThrow();
      await expect(storage.exists(badKey)).rejects.toThrow();
    }
  });

  it('instantiates local, http, and s3 adapters via createAssetStorage factory', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pokemon-assets-factory-'));
    tempDirs.push(dir);

    expect(createAssetStorage({ provider: 'local', assetsDir: dir })).toBeInstanceOf(
      LocalFsAssetStorage,
    );
    expect(
      createAssetStorage({
        provider: 'http',
        assetsDir: dir,
        httpBaseUrl: 'https://assets.example.com/pokemon',
      }),
    ).toBeInstanceOf(HttpAssetStorage);
    expect(
      createAssetStorage({
        provider: 's3',
        assetsDir: dir,
        s3Bucket: 'pokemon-assets-bucket',
        s3Region: 'ap-northeast-1',
      }),
    ).toBeInstanceOf(S3AssetStorage);

    expect(() => createAssetStorage({ provider: 'http', assetsDir: dir })).toThrow();
    expect(() => createAssetStorage({ provider: 's3', assetsDir: dir })).toThrow();
  });
});
