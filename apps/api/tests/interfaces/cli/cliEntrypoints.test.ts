import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import type { PokemonBaseRecord } from '@pokemon/shared';
import { resolveTargetDexIds } from '../../../src/application/catalog/SyncPokeApiUseCase.js';
import { createContainer } from '../../../src/composition/container.js';
import { loadEnv } from '../../../src/infrastructure/config/env.js';
import { parseImportPackArgs } from '../../../src/interfaces/cli/importPack.js';
import { parseSyncArgs } from '../../../src/interfaces/cli/syncPokeApi.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

async function makeValidPngBuffer(): Promise<Buffer> {
  return sharp({
    create: {
      width: 64,
      height: 64,
      channels: 4,
      background: { r: 255, g: 204, b: 0, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

function makeBase(slug: string, dexNumber: number, nameZh: string, nameEn: string): PokemonBaseRecord {
  return {
    slug,
    dexNumber,
    formKey: 'default',
    isDefaultForm: true,
    generation: 1,
    regionZh: '关都地区',
    regionEn: 'Kanto',
    nameZhHans: nameZh,
    nameZhHant: nameZh,
    nameEn,
    pinyin: slug,
    pinyinInitials: slug[0] ?? 'p',
    aliases: [],
    genusZh: '宝可梦',
    genusEn: 'Pokémon',
    types: ['electric'],
    stats: { hp: 50, atk: 50, def: 50, spa: 50, spd: 50, spe: 50, bst: 300 },
    abilities: ['静电'],
    debutGames: ['红', '绿'],
    evolutionHintZh: '独立形态，无进化链',
    flavorTextsZh: ['基础图鉴说明'],
    flavorTextsEn: ['Base dex entry'],
    baseAssetKey: `base/${slug}.png`,
    syncedAt: '2026-12-11T00:00:00.000Z',
  };
}

describe('CLI entrypoints & pack import integration', () => {
  it('parses sync:pokeapi and import:pack CLI args cleanly (ignoring pnpm standalone --)', () => {
    const syncArgs = parseSyncArgs([
      '--',
      '--limit',
      '30',
      '--gen',
      '1,4',
      '--ids',
      '25,150,778',
      '--concurrency',
      '6',
      '--force-images',
      '--skip-seed',
    ]);
    expect(syncArgs.limit).toBe(30);
    expect(syncArgs.generations).toEqual([1, 4]);
    expect(syncArgs.ids).toEqual([25, 150, 778]);
    expect(syncArgs.concurrency).toBe(6);
    expect(syncArgs.forceImages).toBe(true);
    expect(syncArgs.skipSeed).toBe(true);

    expect(resolveTargetDexIds({ limit: 3, ids: [25, 2, 150] })).toEqual([1, 2, 3, 25, 150]);
    expect(resolveTargetDexIds({ all: true })).toHaveLength(1025);

    expect(parseImportPackArgs(['--', './my-pack', '--dry-run'])).toEqual({
      packDir: './my-pack',
      dryRun: true,
      updatedBy: 'cli:import-pack',
    });
    expect(parseImportPackArgs(['--dry-run', '/tmp/pack', '--updated-by', 'ops'])).toEqual({
      packDir: '/tmp/pack',
      dryRun: true,
      updatedBy: 'ops',
    });
    expect(() => parseImportPackArgs(['--dry-run'])).toThrow();
  });

  it('runs ImportPackUseCase via real FsPackSource + SharpImageValidator + SQLite (--dry-run & commit)', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pokemon-cli-pack-ddd-'));
    tempDirs.push(dir);

    const packDir = path.join(dir, 'custom-pack');
    const imagesDir = path.join(packDir, 'images');
    await fs.mkdir(imagesDir, { recursive: true });
    await fs.writeFile(path.join(imagesDir, 'pikachu-hd.png'), await makeValidPngBuffer());
    await fs.writeFile(
      path.join(packDir, 'manifest.json'),
      JSON.stringify({
        version: 1,
        name: 'Kanto Showcase Pack',
        items: [
          {
            slug: 'pikachu',
            customLoreZh: '素材包定制背景故事。',
            mediaAppearances: [{ type: 'movie', title: '特别企划短片', year: 2025 }],
            revealRegions: {
              stage3: [{ cx: 0.5, cy: 0.5, r: 0.25 }],
              stage4: [
                { cx: 0.5, cy: 0.5, r: 0.25 },
                { cx: 0.3, cy: 0.3, r: 0.2 },
              ],
            },
            assetFile: 'pikachu-hd.png',
          },
          {
            dexNumber: 150,
            customExtraHints: ['诞生于基因实验室'],
          },
        ],
      }),
      'utf8',
    );

    const container = createContainer({
      env: loadEnv({
        NODE_ENV: 'test',
        DB_PATH: ':memory:',
        ASSETS_DIR: path.join(dir, 'assets'),
      }),
    });

    try {
      await container.repositories.catalog.upsertBaseMany([
        makeBase('pikachu', 25, '皮卡丘', 'Pikachu'),
        makeBase('mewtwo', 150, '超梦', 'Mewtwo'),
      ]);

      const dryResult = await container.useCases.catalog.importPack.execute({
        packDir,
        dryRun: true,
      });
      expect(dryResult.dryRun).toBe(true);
      expect(dryResult.itemCount).toBe(2);
      expect(dryResult.assetsUploaded).toBe(0);
      expect(dryResult.plannedAssetUploads).toBe(1);
      expect((await container.repositories.catalog.findBySlug('pikachu'))?.hasOverride).toBe(false);

      const liveResult = await container.useCases.catalog.importPack.execute({
        packDir,
        dryRun: false,
        updatedBy: 'cli:test-import',
      });
      expect(liveResult.dryRun).toBe(false);
      expect(liveResult.assetsUploaded).toBe(1);

      const pikachu = await container.repositories.catalog.findBySlug('pikachu');
      expect(pikachu?.customLoreZh).toBe('素材包定制背景故事。');
      expect(pikachu?.getAssetKey()).toMatch(/^custom\/pikachu-[a-f0-9]{12}\.png$/);
      expect(await container.adapters.assets.exists(pikachu!.getAssetKey())).toBe(true);

      const mewtwo = await container.repositories.catalog.findBySlug('mewtwo');
      expect(mewtwo?.customExtraHints).toEqual(['诞生于基因实验室']);
    } finally {
      container.close();
    }
  });

  it('rejects invalid images, path traversal, or unknown Pokemon before making any writes', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pokemon-cli-pack-bad-'));
    tempDirs.push(dir);

    const packDir = path.join(dir, 'bad-pack');
    await fs.mkdir(path.join(packDir, 'images'), { recursive: true });
    await fs.writeFile(path.join(packDir, 'images', 'bad.png'), Buffer.from('not-a-png'));
    await fs.writeFile(
      path.join(packDir, 'manifest.json'),
      JSON.stringify({
        version: 1,
        items: [{ slug: 'pikachu', assetFile: 'bad.png' }],
      }),
      'utf8',
    );

    const container = createContainer({
      env: loadEnv({
        NODE_ENV: 'test',
        DB_PATH: ':memory:',
        ASSETS_DIR: path.join(dir, 'assets'),
      }),
    });

    try {
      await container.repositories.catalog.upsertBase(makeBase('pikachu', 25, '皮卡丘', 'Pikachu'));

      await expect(
        container.useCases.catalog.importPack.execute({ packDir, dryRun: false }),
      ).rejects.toThrow();

      await fs.writeFile(
        path.join(packDir, 'manifest.json'),
        JSON.stringify({
          version: 1,
          items: [{ slug: 'pikachu', assetFile: '../../etc/passwd' }],
        }),
        'utf8',
      );
      await expect(
        container.useCases.catalog.importPack.execute({ packDir, dryRun: true }),
      ).rejects.toThrow();

      await fs.writeFile(
        path.join(packDir, 'manifest.json'),
        JSON.stringify({
          version: 1,
          items: [{ slug: 'unknown-mon', customLoreZh: 'nope' }],
        }),
        'utf8',
      );
      await expect(
        container.useCases.catalog.importPack.execute({ packDir, dryRun: false }),
      ).rejects.toThrow();

      expect((await container.repositories.catalog.findBySlug('pikachu'))?.hasOverride).toBe(false);
    } finally {
      container.close();
    }
  });
});
