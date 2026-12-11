import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY_META,
  STAGE_LADDER,
  getStageConfig,
  getStagePlan,
  getStepConfig,
  isLevelUnlockedAtStep,
} from '../src/index.js';

describe('6-stage ladder and difficulty stage plans', () => {
  it('defines the canonical 6-stage ladder with exact base scores and mask modes', () => {
    expect(STAGE_LADDER).toHaveLength(6);
    expect(STAGE_LADDER.map((s) => s.level)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(STAGE_LADDER.map((s) => s.baseScore)).toEqual([1000, 800, 600, 450, 300, 150]);
    expect(STAGE_LADDER.map((s) => s.maskMode)).toEqual([
      'silhouette',
      'silhouette',
      'reveal25',
      'reveal50',
      'reveal50',
      'reveal50',
    ]);

    for (const stage of STAGE_LADDER) {
      expect(stage.label).toBe(`Lv${stage.level}`);
      expect(stage.titleZh.length).toBeGreaterThan(0);
      expect(stage.descriptionZh.length).toBeGreaterThan(0);
      expect(getStageConfig(stage.level)).toEqual(stage);
    }
  });

  it('builds normal difficulty stage plan across all 6 stages (Lv1..Lv6)', () => {
    const plan = getStagePlan('normal');
    expect(plan).toHaveLength(6);
    expect(plan.map((p) => p.step)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(plan.map((p) => p.label)).toEqual(['Lv1', 'Lv2', 'Lv3', 'Lv4', 'Lv5', 'Lv6']);
    expect(plan.map((p) => p.baseScore)).toEqual([1000, 800, 600, 450, 300, 150]);
    expect(plan.map((p) => p.maskMode)).toEqual([
      'silhouette',
      'silhouette',
      'reveal25',
      'reveal50',
      'reveal50',
      'reveal50',
    ]);
    expect(plan[0]?.unlockedLevels).toEqual([1]);
    expect(plan[5]?.unlockedLevels).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('builds easy difficulty stage plan starting at Lv2 with 6 tries (Lv6+ extra chance)', () => {
    const plan = getStagePlan('easy');
    expect(plan).toHaveLength(6);
    expect(plan.map((p) => p.label)).toEqual(['Lv2', 'Lv3', 'Lv4', 'Lv5', 'Lv6', 'Lv6+']);
    expect(plan.map((p) => p.baseScore)).toEqual([800, 600, 450, 300, 150, 150]);
    expect(plan.map((p) => p.maskMode)).toEqual([
      'silhouette',
      'reveal25',
      'reveal50',
      'reveal50',
      'reveal50',
      'reveal50',
    ]);
    expect(plan[0]?.unlockedLevels).toEqual([1, 2]);
    expect(plan[4]?.unlockedLevels).toEqual([1, 2, 3, 4, 5, 6]);
    expect(plan[5]?.unlockedLevels).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('builds hard difficulty stage plan with 4 tries, skipping Lv4 50% reveal and merging Lv5+Lv6', () => {
    const plan = getStagePlan('hard');
    expect(plan).toHaveLength(4);
    expect(plan.map((p) => p.step)).toEqual([1, 2, 3, 4]);
    expect(plan.map((p) => p.label)).toEqual(['Lv1', 'Lv2', 'Lv3', 'Lv5+6']);
    expect(plan.map((p) => p.baseScore)).toEqual([1000, 800, 600, 300]);
    // Hard mode MUST NEVER unlock reveal50
    expect(plan.map((p) => p.maskMode)).toEqual([
      'silhouette',
      'silhouette',
      'reveal25',
      'reveal25',
    ]);
    expect(plan[3]?.unlockedLevels).toEqual([1, 2, 3, 5, 6]);
    expect(isLevelUnlockedAtStep('hard', 4, 4)).toBe(false);
    expect(isLevelUnlockedAtStep('hard', 4, 5)).toBe(true);
    expect(isLevelUnlockedAtStep('hard', 4, 6)).toBe(true);
  });

  it('returns undefined for out-of-range step lookups and enforces difficulty metadata', () => {
    expect(getStepConfig('normal', 0)).toBeUndefined();
    expect(getStepConfig('normal', 7)).toBeUndefined();
    expect(getStepConfig('hard', 5)).toBeUndefined();
    expect(getStepConfig('hard', 4)?.label).toBe('Lv5+6');

    expect(DIFFICULTY_META.easy.multiplier).toBe(0.8);
    expect(DIFFICULTY_META.easy.allowsDaily).toBe(false);
    expect(DIFFICULTY_META.easy.appliesHardcoreTransform).toBe(false);

    expect(DIFFICULTY_META.normal.multiplier).toBe(1.0);
    expect(DIFFICULTY_META.normal.allowsDaily).toBe(true);
    expect(DIFFICULTY_META.normal.appliesHardcoreTransform).toBe(false);

    expect(DIFFICULTY_META.hard.multiplier).toBe(1.5);
    expect(DIFFICULTY_META.hard.maxSteps).toBe(4);
    expect(DIFFICULTY_META.hard.allowsDaily).toBe(false);
    expect(DIFFICULTY_META.hard.appliesHardcoreTransform).toBe(true);
  });
});
