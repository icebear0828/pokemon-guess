import { describe, expect, it } from 'vitest';
import { getStagePlan, type AuthUser, type PokemonSearchItem } from '@pokemon/shared';
import { filterPokemonCatalog } from '../src/domains/catalog/model/searchMatcher';
import {
  getTrainerInitial,
  resolveTrainerAvatar,
  resolveTrainerDisplayName,
} from '../src/domains/identity/model/trainerProfile';
import {
  buildCharSlots,
  computeLockedStages,
  getHintActionMeta,
  getVisualModeLabel,
  mergeRevealedStats,
  splitRedactedSegments,
} from '../src/domains/game/model/stagePresentation';

const SAMPLE_CATALOG: readonly PokemonSearchItem[] = [
  {
    slug: 'bulbasaur',
    dexNumber: 1,
    nameZhHans: '妙蛙种子',
    nameZhHant: '妙蛙種子',
    nameEn: 'Bulbasaur',
    pinyin: 'miaowazhongzi',
    pinyinInitials: 'mwzz',
    generation: 1,
  },
  {
    slug: 'charizard',
    dexNumber: 6,
    nameZhHans: '喷火龙',
    nameZhHant: '噴火龍',
    nameEn: 'Charizard',
    pinyin: 'penhuolong',
    pinyinInitials: 'phl',
    generation: 1,
  },
  {
    slug: 'pikachu',
    dexNumber: 25,
    nameZhHans: '皮卡丘',
    nameZhHant: '皮卡丘',
    nameEn: 'Pikachu',
    pinyin: 'pikaqiu',
    pinyinInitials: 'pkq',
    generation: 1,
  },
  {
    slug: 'mewtwo',
    dexNumber: 150,
    nameZhHans: '超梦',
    nameZhHant: '超夢',
    nameEn: 'Mewtwo',
    pinyin: 'chaomeng',
    pinyinInitials: 'cm',
    generation: 1,
  },
  {
    slug: 'lucario',
    dexNumber: 448,
    nameZhHans: '路卡利欧',
    nameZhHant: '路卡利歐',
    nameEn: 'Lucario',
    pinyin: 'lukaliou',
    pinyinInitials: 'lklo',
    generation: 4,
  },
];

describe('catalog/model/searchMatcher', () => {
  it('matches Simplified/Traditional Chinese, English, pinyin, initials, and dexNumber', () => {
    expect(filterPokemonCatalog(SAMPLE_CATALOG, '皮卡丘').map((i) => i.slug)).toEqual(['pikachu']);
    expect(filterPokemonCatalog(SAMPLE_CATALOG, '噴火龍').map((i) => i.slug)).toEqual(['charizard']);
    expect(filterPokemonCatalog(SAMPLE_CATALOG, 'PIKA').map((i) => i.slug)).toEqual(['pikachu']);
    expect(filterPokemonCatalog(SAMPLE_CATALOG, 'pikaqiu').map((i) => i.slug)).toEqual(['pikachu']);
    expect(filterPokemonCatalog(SAMPLE_CATALOG, 'pkq').map((i) => i.slug)).toEqual(['pikachu']);
    expect(filterPokemonCatalog(SAMPLE_CATALOG, '#025')[0]?.slug).toBe('pikachu');
    expect(filterPokemonCatalog(SAMPLE_CATALOG, '448')[0]?.slug).toBe('lucario');
  });

  it('excludes guessed slugs and respects generation filters', () => {
    expect(
      filterPokemonCatalog(SAMPLE_CATALOG, 'pkq', { excludedSlugs: new Set(['pikachu']) }),
    ).toEqual([]);
    expect(
      filterPokemonCatalog(SAMPLE_CATALOG, '', { generations: [4] }).map((i) => i.slug),
    ).toEqual(['lucario']);
  });
});

describe('identity/model/trainerProfile', () => {
  it('prefers guildNick over globalName and username, and guildAvatarUrl over avatarUrl', () => {
    const user: AuthUser = {
      discordId: '100001',
      username: 'red_trainer',
      globalName: 'Red',
      guildNick: '冠军小智',
      displayName: '冠军小智',
      avatarUrl: 'https://example.com/global.png',
      guildAvatarUrl: 'https://example.com/guild.png',
      displayAvatarUrl: 'https://example.com/guild.png',
      isGuildMember: true,
      isAdmin: false,
    };

    expect(resolveTrainerDisplayName(user)).toBe('冠军小智');
    expect(resolveTrainerAvatar(user)).toBe('https://example.com/guild.png');
    expect(getTrainerInitial('冠军小智')).toBe('冠');

    const fallbackUser: AuthUser = {
      ...user,
      guildNick: null,
      guildAvatarUrl: null,
      displayName: 'Red',
      displayAvatarUrl: 'https://example.com/global.png',
    };
    expect(resolveTrainerDisplayName(fallbackUser)).toBe('Red');
    expect(resolveTrainerAvatar(fallbackUser)).toBe('https://example.com/global.png');
  });
});

describe('game/model/stagePresentation', () => {
  it('merges Lv3 and Lv5 revealed stats while tracking newly added Lv5 stat keys', () => {
    const result = mergeRevealedStats(
      [
        { key: 'spe', labelZh: '速度', value: 90 },
        { key: 'spa', labelZh: '特攻', value: 50 },
      ],
      [
        { key: 'spa', labelZh: '特攻', value: 50 },
        { key: 'atk', labelZh: '攻击', value: 55 },
      ],
    );

    expect(result.merged.map((s) => s.key)).toEqual(['spe', 'spa', 'atk']);
    expect(Array.from(result.newlyAddedKeys)).toEqual(['atk']);
  });

  it('computes locked future stages, hint action labels, visual labels, and redacted segments', () => {
    const normalPlan = getStagePlan('normal');
    expect(computeLockedStages(normalPlan, 1).map((s) => s.level)).toEqual([2, 3, 4, 5, 6]);
    expect(computeLockedStages(normalPlan, 6)).toEqual([]);

    expect(getHintActionMeta('normal', normalPlan, 1)).toEqual({
      label: '要提示',
      subtext: 'Lv2 · 800 分',
      isFinalGiveUp: false,
    });
    expect(getHintActionMeta('normal', normalPlan, 6)).toEqual({
      label: '放弃并揭晓',
      subtext: '0 分',
      isFinalGiveUp: true,
    });

    expect(getVisualModeLabel('silhouette', false)).toBe('纯剪影');
    expect(getVisualModeLabel('reveal25', false)).toBe('局部揭示 · 25%');
    expect(getVisualModeLabel('reveal50', false)).toBe('深度揭示 · 50%');
    expect(getVisualModeLabel('silhouette', true)).toBe('高清原图');

    expect(splitRedactedSegments('遭遇危险时███会释放电流。')).toEqual([
      { text: '遭遇危险时', redacted: false },
      { text: '███', redacted: true },
      { text: '会释放电流。', redacted: false },
    ]);

    expect(buildCharSlots(3)).toEqual([0, 1, 2]);
  });
});
