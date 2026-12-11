import type {
  Difficulty,
  Generation,
  HardcoreTransform,
  PokemonType,
  StatKey,
} from '../schemas/common.js';

export interface GenerationRegionInfo {
  readonly generation: Generation;
  readonly regionZh: string;
  readonly regionEn: string;
  readonly labelZh: string;
}

export const GENERATION_REGIONS: Readonly<Record<Generation, GenerationRegionInfo>> = {
  1: { generation: 1, regionZh: '关都地区', regionEn: 'Kanto', labelZh: '第 1 世代 · 关都地区' },
  2: { generation: 2, regionZh: '城都地区', regionEn: 'Johto', labelZh: '第 2 世代 · 城都地区' },
  3: { generation: 3, regionZh: '丰缘地区', regionEn: 'Hoenn', labelZh: '第 3 世代 · 丰缘地区' },
  4: { generation: 4, regionZh: '神奥地区', regionEn: 'Sinnoh', labelZh: '第 4 世代 · 神奥地区' },
  5: { generation: 5, regionZh: '合众地区', regionEn: 'Unova', labelZh: '第 5 世代 · 合众地区' },
  6: { generation: 6, regionZh: '卡洛斯地区', regionEn: 'Kalos', labelZh: '第 6 世代 · 卡洛斯地区' },
  7: { generation: 7, regionZh: '阿罗拉地区', regionEn: 'Alola', labelZh: '第 7 世代 · 阿罗拉地区' },
  8: { generation: 8, regionZh: '伽勒尔地区', regionEn: 'Galar', labelZh: '第 8 世代 · 伽勒尔地区' },
  9: { generation: 9, regionZh: '帕底亚地区', regionEn: 'Paldea', labelZh: '第 9 世代 · 帕底亚地区' },
} as const;

export const POKEMON_TYPE_LABELS_ZH: Readonly<Record<PokemonType, string>> = {
  normal: '一般',
  fire: '火',
  water: '水',
  electric: '电',
  grass: '草',
  ice: '冰',
  fighting: '格斗',
  poison: '毒',
  ground: '地面',
  flying: '飞行',
  psychic: '超能力',
  bug: '虫',
  rock: '岩石',
  ghost: '幽灵',
  dragon: '龙',
  dark: '恶',
  steel: '钢',
  fairy: '妖精',
} as const;

export const STAT_LABELS_ZH: Readonly<Record<StatKey, string>> = {
  hp: 'HP',
  atk: '攻击',
  def: '防御',
  spa: '特攻',
  spd: '特防',
  spe: '速度',
} as const;

export const STAT_KEYS: readonly StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;

export interface DifficultyMetadata {
  readonly difficulty: Difficulty;
  readonly labelZh: string;
  readonly shortLabelZh: string;
  readonly descriptionZh: string;
  readonly multiplier: number;
  readonly maxSteps: number;
  readonly allowsDaily: boolean;
  readonly appliesHardcoreTransform: boolean;
}

export const DIFFICULTY_META: Readonly<Record<Difficulty, DifficultyMetadata>> = {
  easy: {
    difficulty: 'easy',
    labelZh: '简单',
    shortLabelZh: '简单 0.8x',
    descriptionZh: 'Lv2 开局 · 6 次机会（含 Lv6 额外机会）',
    multiplier: 0.8,
    maxSteps: 6,
    allowsDaily: false,
    appliesHardcoreTransform: false,
  },
  normal: {
    difficulty: 'normal',
    labelZh: '普通',
    shortLabelZh: '普通 1.0x',
    descriptionZh: 'Lv1–Lv6 标准 6 级递进 · 每日挑战默认档位',
    multiplier: 1.0,
    maxSteps: 6,
    allowsDaily: true,
    appliesHardcoreTransform: false,
  },
  hard: {
    difficulty: 'hard',
    labelZh: '硬核',
    shortLabelZh: '硬核 1.5x',
    descriptionZh: '4 次机会 · 剪影随机镜像/旋转 · 跳过 50% 深度露身体',
    multiplier: 1.5,
    maxSteps: 4,
    allowsDaily: false,
    appliesHardcoreTransform: true,
  },
} as const;

export const HARDCORE_TRANSFORM_LABELS_ZH: Readonly<Record<HardcoreTransform, string>> = {
  none: '无变换',
  flipX: '水平镜像',
  rot90: '顺时针旋转 90°',
  rot180: '旋转 180°',
  rot270: '顺时针旋转 270°',
} as const;
