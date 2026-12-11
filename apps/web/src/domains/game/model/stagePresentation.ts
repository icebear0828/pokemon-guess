import {
  STAGE_LADDER,
  getPotentialScore,
  type Difficulty,
  type MaskedVisualMode,
  type RevealedStat,
  type StageConfig,
  type StageLevel,
  type StagePlanStep,
} from '@pokemon/shared';

export interface MergedRevealedStats {
  readonly merged: readonly RevealedStat[];
  readonly newlyAddedKeys: ReadonlySet<string>;
}

export function mergeRevealedStats(
  lv3Stats: readonly RevealedStat[] | undefined,
  lv5Stats: readonly RevealedStat[] | undefined,
): MergedRevealedStats {
  const map = new Map<string, RevealedStat>();
  const newlyAddedKeys = new Set<string>();

  if (lv3Stats) {
    for (const stat of lv3Stats) {
      map.set(stat.key, stat);
    }
  }

  if (lv5Stats) {
    for (const stat of lv5Stats) {
      if (!map.has(stat.key)) {
        newlyAddedKeys.add(stat.key);
      }
      map.set(stat.key, stat);
    }
  }

  return {
    merged: Array.from(map.values()),
    newlyAddedKeys,
  };
}

export function computeUnlockedLevelSet(
  stagePlan: readonly StagePlanStep[],
  currentStep: number,
): ReadonlySet<StageLevel> {
  const clamped = Math.max(1, Math.min(currentStep, stagePlan.length));
  const stepConfig = stagePlan[clamped - 1];
  return new Set<StageLevel>(stepConfig?.unlockedLevels ?? [1]);
}

export function computePlannedLevelCount(stagePlan: readonly StagePlanStep[]): number {
  const planned = new Set<StageLevel>();
  for (const step of stagePlan) {
    for (const level of step.unlockedLevels) {
      planned.add(level);
    }
  }
  return planned.size;
}

export function computeLockedStages(
  stagePlan: readonly StagePlanStep[],
  currentStep: number,
): readonly StageConfig[] {
  const unlocked = computeUnlockedLevelSet(stagePlan, currentStep);
  const planned = new Set<StageLevel>();
  for (const step of stagePlan) {
    for (const level of step.unlockedLevels) {
      planned.add(level);
    }
  }

  return STAGE_LADDER.filter(
    (stage) => stage.level >= 2 && planned.has(stage.level) && !unlocked.has(stage.level),
  );
}

export interface HintActionMeta {
  readonly label: string;
  readonly subtext: string;
  readonly isFinalGiveUp: boolean;
}

export function getHintActionMeta(
  difficulty: Difficulty,
  stagePlan: readonly StagePlanStep[],
  currentStep: number,
): HintActionMeta {
  const nextStepConfig = stagePlan[currentStep];
  if (!nextStepConfig) {
    return {
      label: '放弃并揭晓',
      subtext: '0 分',
      isFinalGiveUp: true,
    };
  }

  const nextScore = getPotentialScore(difficulty, nextStepConfig.step);
  return {
    label: '要提示',
    subtext: `${nextStepConfig.label} · ${nextScore} 分`,
    isFinalGiveUp: false,
  };
}

export function getVisualModeLabel(maskMode: MaskedVisualMode | undefined, isFinished: boolean): string {
  if (isFinished) {
    return '高清原图';
  }
  if (maskMode === 'reveal25') {
    return '局部揭示 · 25%';
  }
  if (maskMode === 'reveal50') {
    return '深度揭示 · 50%';
  }
  return '纯剪影';
}

export interface RedactedSegment {
  readonly text: string;
  readonly redacted: boolean;
}

const REDACTED_PATTERN = /(█+)/g;

export function splitRedactedSegments(text: string): readonly RedactedSegment[] {
  return text
    .split(REDACTED_PATTERN)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      redacted: /^█+$/.test(part),
    }));
}

export function buildCharSlots(count: number): readonly number[] {
  const safeCount = Math.max(0, Math.min(12, Math.floor(count)));
  return Array.from({ length: safeCount }, (_, index) => index);
}
