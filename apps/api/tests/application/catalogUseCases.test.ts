import { describe, expect, it } from 'vitest';
import {
  BatchUpsertOverridesUseCase,
  GetCatalogSearchIndexUseCase,
  GetPokemonAdminDetailUseCase,
  ImportPackUseCase,
  ResetPokemonOverrideUseCase,
  SyncPokeApiUseCase,
  UpdatePokemonOverrideUseCase,
  UploadPokemonAssetUseCase,
  resolveTargetDexIds,
} from '../../src/application/catalog/index.js';
import {
  FakeImageMaskRenderer,
  FakeImageValidator,
  FakeMediaSeedSource,
  FakePackSource,
  FakePokeApiSource,
  InMemoryAssetStorage,
  InMemoryCatalogRepo,
  makePokemonBase,
  testCryptoSigner,
} from './fakes.js';

describe('Catalog application use cases', () => {
  it('serves spoiler-safe search index and handles admin override lifecycle + asset upload cache invalidation', async () => {
    const catalog = new InMemoryCatalogRepo();
    const assets = new InMemoryAssetStorage();
    const maskRenderer = new FakeImageMaskRenderer();
    const imageValidator = new FakeImageValidator();

    await catalog.upsertBase(makePokemonBase());
    await assets.put('base/pikachu.png', Buffer.from('PNG!orig'), 'image/png');

    const getIndex = new GetCatalogSearchIndexUseCase(catalog);
    const idx = await getIndex.execute();
    expect(idx.payload.total).toBe(1);
    expect(idx.etag).toMatch(/^"[0-9a-f]{24}"$/);

    const getDetail = new GetPokemonAdminDetailUseCase(catalog);
    const detail = await getDetail.execute('pikachu');
    expect(detail.override).toBeNull();

    const updateOverride = new UpdatePokemonOverrideUseCase(catalog, maskRenderer);
    const updated = await updateOverride.execute({
      slug: 'pikachu',
      patch: {
        customLoreZh: '新的背景故事',
        revealRegions: {
          stage3: [{ cx: 0.5, cy: 0.5, r: 0.25 }],
          stage4: [{ cx: 0.3, cy: 0.3, r: 0.3 }],
        },
      },
      actorLabel: 'api-key',
    });
    expect(updated.merged.customLoreZh).toBe('新的背景故事');
    expect(maskRenderer.invalidatedTargets).toHaveLength(1);

    const batchUpsert = new BatchUpsertOverridesUseCase(catalog, maskRenderer);
    const batchRes = await batchUpsert.execute({
      items: [{ slug: 'pikachu', customAliases: ['电鼠'] }],
      actorLabel: 'api-key',
    });
    expect(batchRes).toEqual({ updated: 1, slugs: ['pikachu'] });

    // Upload asset: reject invalid image, reject small dimensions, accept valid PNG
    const uploadAsset = new UploadPokemonAssetUseCase({
      catalog,
      assets,
      imageValidator,
      maskRenderer,
      signer: testCryptoSigner,
    });

    await expect(
      uploadAsset.execute({
        slug: 'pikachu',
        buffer: Buffer.from('not-an-image'),
        actorLabel: 'api-key',
      }),
    ).rejects.toMatchObject({ category: 'UNSUPPORTED_MEDIA_TYPE' });

    await expect(
      uploadAsset.execute({
        slug: 'pikachu',
        buffer: Buffer.from('SMALtiny'),
        actorLabel: 'api-key',
      }),
    ).rejects.toMatchObject({ category: 'VALIDATION', code: 'INVALID_IMAGE_DIMENSIONS' });

    const uploaded = await uploadAsset.execute({
      slug: 'pikachu',
      buffer: Buffer.from('PNG!custom-art'),
      actorLabel: 'api-key',
    });
    expect(uploaded.assetKey).toMatch(/^custom\/pikachu-/);
    expect(uploaded.cacheInvalidated).toBe(true);
    expect(maskRenderer.invalidatedTargets.length).toBe(2);

    // Reset override restores base artwork and invalidates cache
    const resetOverride = new ResetPokemonOverrideUseCase(catalog, maskRenderer);
    const resetRes = await resetOverride.execute('pikachu');
    expect(resetRes).toEqual({ slug: 'pikachu', deleted: true, cacheInvalidated: true });
    expect((await getDetail.execute('pikachu')).override).toBeNull();
  });

  it('runs ImportPackUseCase in dry-run, commit, and rollback-on-DB-error modes', async () => {
    const catalog = new InMemoryCatalogRepo();
    const assets = new InMemoryAssetStorage();
    const maskRenderer = new FakeImageMaskRenderer();
    const imageValidator = new FakeImageValidator();

    await catalog.upsertBase(makePokemonBase());

    const packSource = new FakePackSource(
      {
        version: 1,
        name: 'custom-pack',
        items: [
          {
            dexNumber: 25,
            customLoreZh: '打包导入的背景故事',
            assetFile: 'pikachu.png',
          },
        ],
      },
      new Map([['pikachu.png', Buffer.from('PNG!packed-art')]]),
    );

    const importPack = new ImportPackUseCase({
      catalog,
      assets,
      packSource,
      imageValidator,
      signer: testCryptoSigner,
      maskRenderer,
    });

    // Dry run writes nothing
    const dry = await importPack.execute({ packDir: '/pack', dryRun: true });
    expect(dry.dryRun).toBe(true);
    expect(dry.assetsUploaded).toBe(0);
    expect(dry.plannedAssetUploads).toBe(1);
    expect(assets.store.size).toBe(0);

    // DB failure rolls back newly uploaded assets
    catalog.failNextBatch = true;
    await expect(importPack.execute({ packDir: '/pack', dryRun: false })).rejects.toThrow(
      'Simulated DB transaction failure',
    );
    expect(assets.store.size).toBe(0);

    // Clean commit uploads asset, upserts override, and invalidates mask cache
    const committed = await importPack.execute({ packDir: '/pack', dryRun: false });
    expect(committed.dryRun).toBe(false);
    expect(committed.assetsUploaded).toBe(1);
    expect(assets.store.size).toBe(1);
    expect(maskRenderer.invalidatedTargets).toEqual([{ slug: 'pikachu' }]);
  });

  it('runs SyncPokeApiUseCase idempotently, skips cached artwork, reports failures, and loads media seed', async () => {
    expect(resolveTargetDexIds({ limit: 3, ids: [25] })).toEqual([1, 2, 3, 25]);
    expect(resolveTargetDexIds({ all: true })).toHaveLength(1025);

    const catalog = new InMemoryCatalogRepo();
    const assets = new InMemoryAssetStorage();
    await assets.put('base/pikachu.png', Buffer.from('PNG!cached'), 'image/png');

    const pokeApiSource = new FakePokeApiSource(
      new Map([
        [
          25,
          {
            record: makePokemonBase({ slug: 'pikachu', dexNumber: 25 }),
            artworkUrl: 'https://img.example/25.png',
          },
        ],
        [
          150,
          {
            record: makePokemonBase({
              slug: 'mewtwo',
              dexNumber: 150,
              nameZhHans: '超梦',
              nameEn: 'Mewtwo',
              baseAssetKey: 'base/mewtwo.png',
            }),
            artworkUrl: 'https://img.example/150.png',
          },
        ],
      ]),
      new Set([999]),
    );

    const mediaSeedSource = new FakeMediaSeedSource([
      {
        slug: 'mewtwo',
        dexNumber: 150,
        mediaAppearances: [{ type: 'movie', title: '剧场版《超梦的逆袭》', year: 1998 }],
      },
    ]);

    const syncUseCase = new SyncPokeApiUseCase({
      catalog,
      assets,
      pokeApiSource,
      mediaSeedSource,
    });

    const report = await syncUseCase.execute({
      dexIds: [25, 150, 999],
      concurrency: 2,
    });

    expect(report.requestedCount).toBe(3);
    expect(report.syncedCount).toBe(2);
    expect(report.imagesSkipped).toBe(1); // pikachu already cached
    expect(report.imagesDownloaded).toBe(1); // mewtwo downloaded
    expect(report.failedIds).toHaveLength(1);
    expect(report.failedIds[0]?.id).toBe(999);
    expect(report.seedResult?.inserted).toBe(1);
    expect((await catalog.findBySlug('mewtwo'))?.mediaAppearances).toHaveLength(1);
  });
});
