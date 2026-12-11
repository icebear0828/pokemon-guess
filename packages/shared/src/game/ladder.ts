import type {
  Difficulty,
  MaskedVisualMode,
  StageLevel,
} from '../schemas/common.js';
import type { StagePlanStep } from '../schemas/session.js';

export interface StageConfig {
  readonly level: StageLevel;
  readonly label: string;
  readonly titleZh: string;
  readonly descriptionZh: string;
  readonly maskMode: MaskedVisualMode;
  readonly baseScore: number;
}

export const STAGE_LADDER: readonly StageConfig[] = [
  {
    level: 1,
    label: 'Lv1',
    titleZh: '纯剪影轮廓',
    descriptionZh: '仅展示暗色剪影轮廓，无文字线索',
    maskMode: 'silhouette',
    baseScore: 1000,
  },
  {
    level: 2,
    label: 'Lv2',
    titleZh: '字数与世代',
    descriptionZh: '解锁中英文名字数、初登场世代与地区',
    maskMode: 'silhouette',
    baseScore: 800,
  },
  {
    level: 3,
    label: 'Lv3',
    titleZh: '轻度露身体 + 部分种族值',
    descriptionZh: '揭开约 25% 彩色局部窗口，解锁种族值总和与 2 项数值',
    maskMode: 'reveal25',
    baseScore: 600,
  },
  {
    level: 4,
    label: 'Lv4',
    titleZh: '深度露身体 + 属性分类',
    descriptionZh: '扩大揭开约 50% 彩色局部窗口，解锁属性与图鉴分类',
    maskMode: 'reveal50',
    baseScore: 450,
  },
  {
    level: 5,
    label: 'Lv5',
    titleZh: '脱敏背景故事 + 4 项种族值',
    descriptionZh: '解锁脱敏后的图鉴背景描述，并追加展示至 4 项种族值',
    maskMode: 'reveal50',
    baseScore: 300,
  },
  {
    level: 6,
    label: 'Lv6',
    titleZh: '作品出场与终极提示',
    descriptionZh: '解锁剧场版/作品出场记录（或兜底线索）与英文首字母、进化阶段',
    maskMode: 'reveal50',
    baseScore: 150,
  },
] as const;

const STAGE_BY_LEVEL: Readonly<Record<StageLevel, StageConfig>> = {
  1: STAGE_LADDER[0]!,
  2: STAGE_LADDER[1]!,
  3: STAGE_LADDER[2]!,
  4: STAGE_LADDER[3]!,
  5: STAGE_LADDER[4]!,
  6: STAGE_LADDER[5]!,
};

export function getStageConfig(level: StageLevel): StageConfig {
  return STAGE_BY_LEVEL[level];
}

export const STAGE_PLANS: Readonly<Record<Difficulty, readonly StagePlanStep[]>> = {
  easy: [
    {
      step: 1,
      label: 'Lv2',
      titleZh: '字数与世代',
      unlockedLevels: [1, 2],
      maskMode: 'silhouette',
      baseScore: 800,
    },
    {
      step: 2,
      label: 'Lv3',
      titleZh: '轻度露身体 + 部分种族值',
      unlockedLevels: [1, 2, 3],
      maskMode: 'reveal25',
      baseScore: 600,
    },
    {
      step: 3,
      label: 'Lv4',
      titleZh: '深度露身体 + 属性分类',
      unlockedLevels: [1, 2, 3, 4],
      maskMode: 'reveal50',
      baseScore: 450,
    },
    {
      step: 4,
      label: 'Lv5',
      titleZh: '脱敏背景故事 + 4 项种族值',
      unlockedLevels: [1, 2, 3, 4, 5],
      maskMode: 'reveal50',
      baseScore: 300,
    },
    {
      step: 5,
      label: 'Lv6',
      titleZh: '作品出场与终极提示',
      unlockedLevels: [1, 2, 3, 4, 5, 6],
      maskMode: 'reveal50',
      baseScore: 150,
    },
    {
      step: 6,
      label: 'Lv6+',
      titleZh: '终极提示（额外机会）',
      unlockedLevels: [1, 2, 3, 4, 5, 6],
      maskMode: 'reveal50',
      baseScore: 150,
    },
  ],
  normal: [
    {
      step: 1,
      label: 'Lv1',
      titleZh: '纯剪影轮廓',
      unlockedLevels: [1],
      maskMode: 'silhouette',
      baseScore: 1000,
    },
    {
      step: 2,
      label: 'Lv2',
      titleZh: '字数与世代',
      unlockedLevels: [1, 2],
      maskMode: 'silhouette',
      baseScore: 800,
    },
    {
      step: 3,
      label: 'Lv3',
      titleZh: '轻度露身体 + 部分种族值',
      unlockedLevels: [1, 2, 3],
      maskMode: 'reveal25',
      baseScore: 600,
    },
    {
      step: 4,
      label: 'Lv4',
      titleZh: '深度露身体 + 属性分类',
      unlockedLevels: [1, 2, 3, 4],
      maskMode: 'reveal50',
      baseScore: 450,
    },
    {
      step: 5,
      label: 'Lv5',
      titleZh: '脱敏背景故事 + 4 项种族值',
      unlockedLevels: [1, 2, 3, 4, 5],
      maskMode: 'reveal50',
      baseScore: 300,
    },
    {
      step: 6,
      label: 'Lv6',
      titleZh: '作品出场与终极提示',
      unlockedLevels: [1, 2, 3, 4, 5, 6],
      maskMode: 'reveal50',
      baseScore: 150,
    },
  ],
  hard: [
    {
      step: 1,
      label: 'Lv1',
      titleZh: '纯剪影轮廓（硬核变换）',
      unlockedLevels: [1],
      maskMode: 'silhouette',
      baseScore: 1000,
    },
    {
      step: 2,
      label: 'Lv2',
      titleZh: '字数与世代',
      unlockedLevels: [1, 2],
      maskMode: 'silhouette',
      baseScore: 800,
    },
    {
      step: 3,
      label: 'Lv3',
      titleZh: '轻度露身体 + 部分种族值',
      unlockedLevels: [1, 2, 3],
      maskMode: 'reveal25',
      baseScore: 600,
    },
    {
      step: 4,
      label: 'Lv5+6',
      titleZh: '脱敏故事 + 作品终极提示（无 50% 露身体）',
      unlockedLevels: [1, 2, 3, 5, 6],
      maskMode: 'reveal25',
      baseScore: 300,
    },
  ],
} as const;

export function getStagePlan(difficulty: Difficulty): readonly StagePlanStep[] {
  return STAGE_PLANS[difficulty];
}

export function getStepConfig(difficulty: Difficulty, step: number): StagePlanStep | undefined {
  if (!Number.isInteger(step) || step < 1) {
    return undefined;
  }
  const plan = STAGE_PLANS[difficulty];
  return plan[step - 1];
}

export function isLevelUnlockedAtStep(
  difficulty: Difficulty,
  step: number,
  level: StageLevel,
): boolean {
  const stepConfig = getStepConfig(difficulty, step);
  if (!stepConfig) {
    return false;
  }
  return stepConfig.unlockedLevels.includes(level);
}
