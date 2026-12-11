import {
  ACTIVE_HARDCORE_TRANSFORMS,
  type Difficulty,
  type HardcoreTransform,
} from '@pokemon/shared';
import type { IdGeneratorPort } from '../shared/ports.js';

export function chooseHardcoreTransform(
  difficulty: Difficulty,
  idGen: IdGeneratorPort,
): HardcoreTransform {
  if (difficulty !== 'hard') {
    return 'none';
  }
  const index = idGen.randomInt(ACTIVE_HARDCORE_TRANSFORMS.length);
  return ACTIVE_HARDCORE_TRANSFORMS[index] ?? 'flipX';
}

export const HardcoreTransformPolicy = {
  choose: chooseHardcoreTransform,
} as const;
