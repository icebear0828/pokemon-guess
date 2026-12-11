import { z } from 'zod';

export const DifficultySchema = z.enum(['easy', 'normal', 'hard']);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const GameModeSchema = z.enum(['daily', 'endless']);
export type GameMode = z.infer<typeof GameModeSchema>;

export const GenerationSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
  z.literal(7),
  z.literal(8),
  z.literal(9),
]);
export type Generation = z.infer<typeof GenerationSchema>;

export const ALL_GENERATIONS: readonly Generation[] = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export const ActiveHardcoreTransformSchema = z.enum(['flipX', 'rot90', 'rot180', 'rot270']);
export type ActiveHardcoreTransform = z.infer<typeof ActiveHardcoreTransformSchema>;

export const ACTIVE_HARDCORE_TRANSFORMS: readonly ActiveHardcoreTransform[] = [
  'flipX',
  'rot90',
  'rot180',
  'rot270',
] as const;

export const HardcoreTransformSchema = z.enum(['none', 'flipX', 'rot90', 'rot180', 'rot270']);
export type HardcoreTransform = z.infer<typeof HardcoreTransformSchema>;

export const PokemonSlugSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Pokemon slug must be lowercase alphanumeric kebab-case');
export type PokemonSlug = z.infer<typeof PokemonSlugSchema>;

export const DateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date key must match YYYY-MM-DD');
export type DateKey = z.infer<typeof DateKeySchema>;

export const SessionStatusSchema = z.enum(['playing', 'won', 'lost']);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export const MaskedVisualModeSchema = z.enum(['silhouette', 'reveal25', 'reveal50']);
export type MaskedVisualMode = z.infer<typeof MaskedVisualModeSchema>;

export const MaskModeSchema = z.enum(['silhouette', 'reveal25', 'reveal50', 'reveal']);
export type MaskMode = z.infer<typeof MaskModeSchema>;

export const StageLevelSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
]);
export type StageLevel = z.infer<typeof StageLevelSchema>;

export const PokemonTypeSchema = z.enum([
  'normal',
  'fire',
  'water',
  'electric',
  'grass',
  'ice',
  'fighting',
  'poison',
  'ground',
  'flying',
  'psychic',
  'bug',
  'rock',
  'ghost',
  'dragon',
  'dark',
  'steel',
  'fairy',
]);
export type PokemonType = z.infer<typeof PokemonTypeSchema>;

export const StatKeySchema = z.enum(['hp', 'atk', 'def', 'spa', 'spd', 'spe']);
export type StatKey = z.infer<typeof StatKeySchema>;

export const ApiErrorSchema = z.object({
  error: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
