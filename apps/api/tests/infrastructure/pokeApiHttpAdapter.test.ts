import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SyncPokeApiUseCase } from '../../src/application/catalog/SyncPokeApiUseCase.js';
import {
  initDatabase,
  SqliteCatalogRepository,
} from '../../src/infrastructure/persistence/sqlite/index.js';
import {
  buildArtworkCandidateUrls,
  buildEvolutionHintZh,
  PokeApiHttpAdapter,
  type PokeApiEvolutionChainNode,
} from '../../src/infrastructure/pokeapi/index.js';
import {
  JsonMediaSeedSource,
  LocalFsAssetStorage,
} from '../../src/infrastructure/storage/index.js';

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
  0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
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

describe('PokeApiHttpAdapter helpers', () => {
  it('generates spoiler-free Chinese evolution hints and jsDelivr artwork mirror fallbacks', () => {
    const pikachuChain: PokeApiEvolutionChainNode = {
      species: { name: 'pichu' },
      evolves_to: [
        {
          species: { name: 'pikachu' },
          evolves_to: [{ species: { name: 'raichu' }, evolves_to: [] }],
        },
      ],
    };

    const pikachuHint = buildEvolutionHintZh(pikachuChain, 'pikachu', false, false);
    expect(pikachuHint).toContain('3 阶');
    expect(pikachuHint).toContain('第 2 阶段');
    expect(pikachuHint.toLowerCase()).not.toContain('pichu');
    expect(pikachuHint.toLowerCase()).not.toContain('raichu');

    const eeveeChain: PokeApiEvolutionChainNode = {
      species: { name: 'eevee' },
      evolves_to: [
        { species: { name: 'vaporeon' }, evolves_to: [] },
        { species: { name: 'jolteon' }, evolves_to: [] },
        { species: { name: 'flareon' }, evolves_to: [] },
      ],
    };
    expect(buildEvolutionHintZh(eeveeChain, 'eevee', false, false)).toContain('3 条分支');
    expect(
      buildEvolutionHintZh({ species: { name: 'mewtwo' }, evolves_to: [] }, 'mewtwo', true, false),
    ).toContain('传说');

    expect(
      buildArtworkCandidateUrls(
        'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png',
      ),
    ).toEqual([
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png',
      'https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/other/official-artwork/25.png',
    ]);
  });

  it('syncs localized zh-hans data, downloads artwork with mirror fallback, and preserves admin overrides on re-sync', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pokemon-pokeapi-ddd-'));
    tempDirs.push(dir);
    const seedPath = path.join(dir, 'seed.json');
    await fs.writeFile(
      seedPath,
      JSON.stringify([
        {
          slug: 'mimikyu',
          dexNumber: 778,
          mediaAppearances: [
            { type: 'anime', title: '动画《宝可梦 太阳&月亮》', year: 2016, roleNote: '经典反派主力' },
          ],
        },
      ]),
      'utf8',
    );

    let mirrorDownloads = 0;
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (url.endsWith('/pokemon-species/778')) {
        return new Response(
          JSON.stringify({
            id: 778,
            name: 'mimikyu',
            is_legendary: false,
            is_mythical: false,
            generation: { name: 'generation-vii' },
            evolution_chain: { url: 'https://pokeapi.co/api/v2/evolution-chain/404/' },
            varieties: [
              {
                is_default: true,
                pokemon: { name: 'mimikyu-disguised', url: 'https://pokeapi.co/api/v2/pokemon/778/' },
              },
            ],
            names: [
              { language: { name: 'zh-hans' }, name: '谜拟丘' },
              { language: { name: 'zh-hant' }, name: '謎擬Q' },
              { language: { name: 'en' }, name: 'Mimikyu' },
            ],
            genera: [
              { language: { name: 'zh-hans' }, genus: '画皮宝可梦' },
              { language: { name: 'en' }, genus: 'Disguise Pokémon' },
            ],
            flavor_text_entries: [
              {
                language: { name: 'zh-hans' },
                flavor_text: '为了和人类亲近而披着破布。\n真面目绝对不能看。',
                version: { name: 'sun' },
              },
              {
                language: { name: 'en' },
                flavor_text: 'Its actual appearance is unknown.\nA scholar who saw what was under its rag died.',
                version: { name: 'sun' },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      if (url.endsWith('/pokemon/778/') || url.endsWith('/pokemon/778')) {
        return new Response(
          JSON.stringify({
            id: 778,
            name: 'mimikyu-disguised',
            types: [
              { slot: 1, type: { name: 'ghost' } },
              { slot: 2, type: { name: 'fairy' } },
            ],
            stats: [
              { base_stat: 55, stat: { name: 'hp' } },
              { base_stat: 90, stat: { name: 'attack' } },
              { base_stat: 80, stat: { name: 'defense' } },
              { base_stat: 50, stat: { name: 'special-attack' } },
              { base_stat: 105, stat: { name: 'special-defense' } },
              { base_stat: 96, stat: { name: 'speed' } },
            ],
            abilities: [
              { ability: { name: 'disguise', url: 'https://pokeapi.co/api/v2/ability/209/' }, is_hidden: false },
            ],
            sprites: {
              front_default: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/778.png',
              other: {
                'official-artwork': {
                  front_default: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/778.png',
                },
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      if (url.endsWith('/evolution-chain/404/')) {
        return new Response(
          JSON.stringify({ id: 404, chain: { species: { name: 'mimikyu' }, evolves_to: [] } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      if (url.endsWith('/ability/209/')) {
        return new Response(
          JSON.stringify({
            name: 'disguise',
            names: [
              { language: { name: 'zh-hans' }, name: '画皮' },
              { language: { name: 'en' }, name: 'Disguise' },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      // Simulate primary raw.githubusercontent.com TLS failure, forcing jsDelivr mirror fallback
      if (url.startsWith('https://raw.githubusercontent.com/')) {
        throw new Error('ECONNRESET');
      }

      if (url.startsWith('https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/')) {
        mirrorDownloads += 1;
        return new Response(PNG_BYTES, { status: 200, headers: { 'content-type': 'image/png' } });
      }

      return new Response('Not Found', { status: 404 });
    };

    const ctx = initDatabase(':memory:');
    try {
      const catalog = new SqliteCatalogRepository(ctx.db, ctx.sqlite);
      const assets = new LocalFsAssetStorage(path.join(dir, 'assets'));
      const pokeApiSource = new PokeApiHttpAdapter({ fetchImpl: mockFetch });
      const mediaSeedSource = new JsonMediaSeedSource(seedPath);
      const syncUseCase = new SyncPokeApiUseCase({
        catalog,
        assets,
        pokeApiSource,
        mediaSeedSource,
      });

      const report1 = await syncUseCase.execute({ dexIds: [778], concurrency: 2 });
      expect(report1.syncedCount).toBe(1);
      expect(report1.failedIds).toEqual([]);
      expect(report1.imagesDownloaded).toBe(1);
      expect(mirrorDownloads).toBe(1);
      expect(report1.seedResult?.inserted).toBe(1);

      const entry = await catalog.findBySlug('mimikyu');
      expect(entry?.nameZhHans).toBe('谜拟丘');
      expect(entry?.nameZhHant).toBe('謎擬Q');
      expect(entry?.abilities).toEqual(['画皮']);
      expect(entry?.stats.bst).toBe(476);
      expect(entry?.mediaAppearances[0]?.title).toBe('动画《宝可梦 太阳&月亮》');
      expect(await assets.exists('base/mimikyu.png')).toBe(true);

      await catalog.upsertOverride(
        'mimikyu',
        {
          customLoreZh: '管理员定制背景故事',
          mediaAppearances: [{ type: 'other', title: '管理员保留作品', year: 2024 }],
        },
        'admin:100000000000000001',
      );

      const report2 = await syncUseCase.execute({ dexIds: [778], concurrency: 2 });
      expect(report2.imagesDownloaded).toBe(0);
      expect(report2.imagesSkipped).toBe(1);
      expect(report2.seedResult?.skippedAdminOverrides).toBe(1);

      const afterResync = await catalog.findBySlug('mimikyu');
      expect(afterResync?.customLoreZh).toBe('管理员定制背景故事');
      expect(afterResync?.mediaAppearances[0]?.title).toBe('管理员保留作品');
    } finally {
      ctx.close();
    }
  });
});
