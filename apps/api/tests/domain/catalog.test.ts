import { describe, expect, it } from 'vitest';
import type { PokemonBaseRecord, PokemonOverrideRecord } from '@pokemon/shared';
import { LoreRedactor, PokemonEntry } from '../../src/domain/catalog/index.js';

function makeBase(overrides: Partial<PokemonBaseRecord> = {}): PokemonBaseRecord {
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
    aliases: ['比卡超'],
    genusZh: '鼠宝可梦',
    genusEn: 'Mouse Pokémon',
    types: ['electric'],
    stats: { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90, bst: 320 },
    abilities: ['静电', '避雷针'],
    debutGames: ['红', '绿'],
    evolutionHintZh: '可进化为雷丘',
    flavorTextsZh: ['皮卡丘双颊有电力袋。'],
    flavorTextsEn: ['Pikachu stores electricity in its cheeks.'],
    baseAssetKey: 'base/pikachu.png',
    syncedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('PokemonEntry aggregate', () => {
  it('composes base record with no override preserving defaults and spoiler-safe search item', () => {
    const entry = PokemonEntry.compose(makeBase(), null);

    expect(entry.isPlayable()).toBe(true);
    expect(entry.hasOverride).toBe(false);
    expect(entry.getAssetKey()).toBe('base/pikachu.png');
    expect(entry.getDisplayNames()).toEqual({
      zhHans: '皮卡丘',
      zhHant: '皮卡丘',
      en: 'Pikachu',
    });
    expect(entry.getEffectiveLore()).toEqual({
      zh: '皮卡丘双颊有电力袋。',
      en: 'Pikachu stores electricity in its cheeks.',
    });
    expect(entry.getEffectiveAliases()).toEqual(['比卡超']);

    const searchItem = entry.toSearchItem();
    expect(Object.keys(searchItem).sort()).toEqual([
      'dexNumber',
      'generation',
      'nameEn',
      'nameZhHans',
      'nameZhHant',
      'pinyin',
      'pinyinInitials',
      'slug',
    ]);
  });

  it('merges administrative override, deduplicates aliases, recomputes pinyin, and honors enabled/assetKey', () => {
    const override: PokemonOverrideRecord = {
      slug: 'pikachu',
      enabled: false,
      customNames: { zhHans: '电鼠王', en: 'PikaKing' },
      customAliases: ['比卡超', '闪电鼠'],
      customLoreZh: '覆盖后的图鉴手记。',
      mediaAppearances: [{ type: 'movie', title: '剧场版示例', year: 2020 }],
      customExtraHints: ['尾巴呈闪电状'],
      customAssetKey: 'custom/pikachu-abc123.png',
      revealRegions: {
        stage3: [{ cx: 0.5, cy: 0.5, r: 0.2 }],
        stage4: [{ cx: 0.3, cy: 0.3, r: 0.3 }],
      },
      updatedBy: 'admin',
      updatedAt: '2026-02-01T00:00:00.000Z',
    };

    const entry = PokemonEntry.compose(makeBase(), override, () => ({
      pinyin: 'dianshuwang',
      pinyinInitials: 'dsw',
    }));

    expect(entry.isPlayable()).toBe(false);
    expect(entry.hasOverride).toBe(true);
    expect(entry.getAssetKey()).toBe('custom/pikachu-abc123.png');
    expect(entry.getDisplayNames()).toEqual({
      zhHans: '电鼠王',
      zhHant: '皮卡丘',
      en: 'PikaKing',
    });
    expect(entry.getEffectiveAliases()).toEqual(['比卡超', '闪电鼠']);
    expect(entry.getEffectiveLore().zh).toBe('覆盖后的图鉴手记。');
    expect(entry.toSearchItem().pinyin).toBe('dianshuwang');
    expect(entry.toSearchItem().pinyinInitials).toBe('dsw');
  });
});

describe('LoreRedactor domain service', () => {
  it('redacts zh-Hans, zh-Hant, English names (case-insensitive/plural/possessive) and aliases', () => {
    const mewtwo = PokemonEntry.compose(
      makeBase({
        slug: 'mewtwo',
        dexNumber: 150,
        nameZhHans: '超梦',
        nameZhHant: '超夢',
        nameEn: 'Mewtwo',
        aliases: ['基因原型', 'M2'],
      }),
      null,
    );

    const zhOut = LoreRedactor.redact('超梦（超夢）是由基因原型克隆的代号M2。', mewtwo);
    expect(zhOut).not.toContain('超梦');
    expect(zhOut).not.toContain('超夢');
    expect(zhOut).not.toContain('基因原型');
    expect(zhOut).not.toContain('M2');
    expect(zhOut).toContain('███');

    const enOut = LoreRedactor.redact("MEWTWO's mind is sharp. Mewtwos are unique.", mewtwo);
    expect(enOut.toLowerCase()).not.toContain('mewtwo');
    expect(enOut).toContain('███');
  });

  it('preserves unrelated English words containing short Pokemon names', () => {
    const natu = PokemonEntry.compose(
      makeBase({
        slug: 'natu',
        dexNumber: 177,
        nameZhHans: '天然雀',
        nameZhHant: '天然雀',
        nameEn: 'Natu',
        aliases: [],
      }),
      null,
    );

    const out = LoreRedactor.redact('By nature, Natu lives in natural forests.', natu);
    expect(out).toBe('By nature, ███ lives in natural forests.');
  });

  it('normalizes PokéAPI form-feed and newline characters cleanly', () => {
    const pikachu = PokemonEntry.compose(makeBase(), null);
    expect(LoreRedactor.redact('Pikachu\fstores\npower\rin cheeks.', pikachu)).toBe(
      '███ stores power in cheeks.',
    );
  });
});
