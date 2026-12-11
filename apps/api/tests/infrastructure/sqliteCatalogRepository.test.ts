import { describe, expect, it } from 'vitest';
import { MergedPokemonSchema, type PokemonBaseRecord } from '@pokemon/shared';
import {
  initDatabase,
  SqliteCatalogRepository,
} from '../../src/infrastructure/persistence/sqlite/index.js';
import { computePinyin } from '../../src/infrastructure/pokeapi/pinyin.js';

function makeBaseRecord(overrides: Partial<PokemonBaseRecord> = {}): PokemonBaseRecord {
  return {
    slug: 'pikachu',
    dexNumber: 25,
    formKey: 'default',
    isDefaultForm: true,
    generation: 1,
    regionZh: '关都地区',
    regionEn: 'Kanto',
    nameZhHans: '皮卡丘',
    nameZhHant: '皮卡丘',
    nameEn: 'Pikachu',
    pinyin: 'pikaqiu',
    pinyinInitials: 'pkq',
    aliases: [],
    genusZh: '鼠宝可梦',
    genusEn: 'Mouse Pokémon',
    types: ['electric'],
    stats: { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90, bst: 320 },
    abilities: ['静电', '避雷针'],
    debutGames: ['红', '绿'],
    evolutionHintZh: '共 3 阶进化链，当前处于第 2 阶段（中间进化形态）',
    flavorTextsZh: ['脸颊两侧有小小的电力袋。遇到危险时就会放电。'],
    flavorTextsEn: [
      'When it is angered, it immediately discharges the energy stored in the pouches in its cheeks.',
    ],
    baseAssetKey: 'base/pikachu.png',
    syncedAt: '2026-12-11T00:00:00.000Z',
    ...overrides,
  };
}

describe('computePinyin', () => {
  it('computes full pinyin and initials cleanly without tones', () => {
    expect(computePinyin('皮卡丘')).toEqual({ pinyin: 'pikaqiu', pinyinInitials: 'pkq' });
    expect(computePinyin('绿毛虫')).toEqual({ pinyin: 'lvmaochong', pinyinInitials: 'lmc' });
    expect(computePinyin('多边兽Ⅱ')).toEqual({ pinyin: 'duobianshou', pinyinInitials: 'dbs' });
  });
});

describe('SqliteCatalogRepository', () => {
  it('merges base + override non-destructively across PokéAPI re-syncs', async () => {
    const ctx = initDatabase(':memory:');
    try {
      const repo = new SqliteCatalogRepository(ctx.db, ctx.sqlite);
      await repo.upsertBase(makeBaseRecord());

      await repo.upsertOverride(
        'pikachu',
        {
          customLoreZh: '自定义背景描述：电气老鼠。',
          customAssetKey: 'custom/pikachu-deadbeef.png',
          mediaAppearances: [
            { type: 'movie', title: '真人电影《大侦探皮卡丘》', year: 2019 },
          ],
          revealRegions: {
            stage3: [{ cx: 0.5, cy: 0.4, r: 0.2 }],
            stage4: [
              { cx: 0.5, cy: 0.4, r: 0.2 },
              { cx: 0.3, cy: 0.7, r: 0.25 },
            ],
          },
        },
        'admin:100000000000000001',
      );

      await repo.upsertBase(
        makeBaseRecord({
          stats: { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 95, bst: 325 },
          syncedAt: '2026-12-12T00:00:00.000Z',
        }),
      );

      const entry = await repo.findBySlug('pikachu');
      expect(entry).not.toBeNull();
      const validated = MergedPokemonSchema.parse(entry!.toMergedRecord());
      expect(validated.stats.spe).toBe(95);
      expect(validated.assetKey).toBe('custom/pikachu-deadbeef.png');
      expect(validated.customLoreZh).toBe('自定义背景描述：电气老鼠。');
      expect(validated.mediaAppearances).toHaveLength(1);
      expect(validated.revealRegions?.stage3).toHaveLength(1);
      expect(validated.hasOverride).toBe(true);

      const detail = await repo.findDetailBySlug('pikachu');
      expect(detail?.base.baseAssetKey).toBe('base/pikachu.png');
      expect(detail?.override?.customAssetKey).toBe('custom/pikachu-deadbeef.png');
      expect(detail?.merged.assetKey).toBe('custom/pikachu-deadbeef.png');
    } finally {
      ctx.close();
    }
  });

  it('caches search index + ETag in memory and automatically invalidates on any write', async () => {
    const ctx = initDatabase(':memory:');
    try {
      const repo = new SqliteCatalogRepository(ctx.db, ctx.sqlite);
      await repo.upsertBaseMany([
        makeBaseRecord({
          slug: 'mewtwo',
          dexNumber: 150,
          nameZhHans: '超梦',
          nameZhHant: '超夢',
          nameEn: 'Mewtwo',
          pinyin: 'chaomeng',
          pinyinInitials: 'cm',
          types: ['psychic'],
          baseAssetKey: 'base/mewtwo.png',
        }),
        makeBaseRecord(),
        makeBaseRecord({
          slug: 'lucario',
          dexNumber: 448,
          generation: 4,
          regionZh: '神奥地区',
          regionEn: 'Sinnoh',
          nameZhHans: '路卡利欧',
          nameZhHant: '路卡利歐',
          nameEn: 'Lucario',
          pinyin: 'lukaliou',
          pinyinInitials: 'lklo',
          types: ['fighting', 'steel'],
          baseAssetKey: 'base/lucario.png',
        }),
      ]);

      const first = await repo.getSearchIndex();
      expect(first.items).toHaveLength(3);
      expect(repo.getSearchIndexCacheStats()).toEqual({ size: 1, hits: 0 });

      const second = await repo.getSearchIndex();
      expect(second.etag).toBe(first.etag);
      expect(repo.getSearchIndexCacheStats()).toEqual({ size: 1, hits: 1 });

      // Disable mewtwo and override lucario's custom zhHans name -> invalidates cache
      await repo.upsertOverride('mewtwo', { enabled: false }, 'admin:1');
      expect(repo.getSearchIndexCacheStats().size).toBe(0);

      await repo.upsertOverride('lucario', { customNames: { zhHans: '波导勇者' } }, 'admin:1');

      const afterEdit = await repo.getSearchIndex();
      expect(afterEdit.etag).not.toBe(first.etag);
      expect(afterEdit.items.map((item) => item.slug)).toEqual(['pikachu', 'lucario']);
      expect(afterEdit.items[1]?.nameZhHans).toBe('波导勇者');
      expect(afterEdit.items[1]?.pinyin).toBe('bodaoyongzhe');
      expect(afterEdit.items[1]?.pinyinInitials).toBe('bdyz');

      // Strictly verify NO spoiler fields exist in serialized search items
      const allowedKeys = [
        'dexNumber',
        'generation',
        'nameEn',
        'nameZhHans',
        'nameZhHant',
        'pinyin',
        'pinyinInitials',
        'slug',
      ];
      for (const item of afterEdit.items) {
        expect(Object.keys(item).sort()).toEqual(allowedKeys);
      }

      // Deleting override invalidates cache again
      await repo.deleteOverride('mewtwo');
      const afterDelete = await repo.getSearchIndex();
      expect(afterDelete.items).toHaveLength(3);
      expect(afterDelete.etag).not.toBe(afterEdit.etag);
    } finally {
      ctx.close();
    }
  });

  it('supports atomic batch rollback and idempotent media seed loading preserving admin edits', async () => {
    const ctx = initDatabase(':memory:');
    try {
      const repo = new SqliteCatalogRepository(ctx.db, ctx.sqlite);
      await repo.upsertBaseMany([
        makeBaseRecord(),
        makeBaseRecord({
          slug: 'mewtwo',
          dexNumber: 150,
          nameZhHans: '超梦',
          nameZhHant: '超夢',
          nameEn: 'Mewtwo',
          pinyin: 'chaomeng',
          pinyinInitials: 'cm',
          types: ['psychic'],
          baseAssetKey: 'base/mewtwo.png',
        }),
      ]);

      await expect(
        repo.batchUpsertOverrides(
          [
            { slug: 'pikachu', customLoreZh: 'should-rollback' },
            { slug: 'nonexistent-slug', customLoreZh: 'boom' },
          ],
          'admin:batch',
        ),
      ).rejects.toThrow();

      expect((await repo.findBySlug('pikachu'))?.customLoreZh).toBeNull();

      await repo.upsertOverride(
        'mewtwo',
        {
          mediaAppearances: [{ type: 'movie', title: '管理员定制电影', year: 2025 }],
        },
        'admin:100000000000000001',
      );

      const res1 = await repo.applyMediaSeedEntries([
        {
          slug: 'pikachu',
          dexNumber: 25,
          mediaAppearances: [{ type: 'movie', title: '种子电影 A', year: 1998 }],
        },
        {
          slug: 'mewtwo',
          dexNumber: 150,
          mediaAppearances: [{ type: 'movie', title: '种子电影 B', year: 1998 }],
        },
        {
          slug: 'lugia',
          dexNumber: 249,
          mediaAppearances: [{ type: 'movie', title: '种子电影 C', year: 1999 }],
        },
      ]);

      expect(res1.inserted).toBe(1);
      expect(res1.skippedAdminOverrides).toBe(1);
      expect(res1.skippedMissingBase).toBe(1);
      expect((await repo.findBySlug('pikachu'))?.mediaAppearances[0]?.title).toBe('种子电影 A');
      expect((await repo.findBySlug('mewtwo'))?.mediaAppearances[0]?.title).toBe('管理员定制电影');

      const res2 = await repo.applyMediaSeedEntries([
        {
          slug: 'pikachu',
          dexNumber: 25,
          mediaAppearances: [{ type: 'movie', title: '种子电影 A-更新版', year: 1998 }],
        },
        {
          slug: 'mewtwo',
          dexNumber: 150,
          mediaAppearances: [{ type: 'movie', title: '种子电影 B-更新版', year: 1998 }],
        },
      ]);

      expect(res2.updated).toBe(1);
      expect(res2.skippedAdminOverrides).toBe(1);
      expect((await repo.findBySlug('pikachu'))?.mediaAppearances[0]?.title).toBe('种子电影 A-更新版');
      expect((await repo.findBySlug('mewtwo'))?.mediaAppearances[0]?.title).toBe('管理员定制电影');
    } finally {
      ctx.close();
    }
  });
});
