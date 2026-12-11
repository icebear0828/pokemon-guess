import { z } from 'zod';
import { BaseStatsSchema, MediaAppearanceSchema } from './catalog.js';
import {
  DateKeySchema,
  DifficultySchema,
  GameModeSchema,
  GenerationSchema,
  HardcoreTransformSchema,
  MaskedVisualModeSchema,
  PokemonSlugSchema,
  PokemonTypeSchema,
  SessionStatusSchema,
  StageLevelSchema,
  StatKeySchema,
} from './common.js';

export const StagePlanStepSchema = z.object({
  step: z.number().int().min(1).max(6),
  label: z.string().min(1),
  titleZh: z.string().min(1),
  unlockedLevels: z.array(StageLevelSchema).min(1),
  maskMode: MaskedVisualModeSchema,
  baseScore: z.number().int().positive(),
});
export type StagePlanStep = z.infer<typeof StagePlanStepSchema>;

export const RevealedStatSchema = z.object({
  key: StatKeySchema,
  labelZh: z.string().min(1),
  value: z.number().int().min(1).max(255),
});
export type RevealedStat = z.infer<typeof RevealedStatSchema>;

export const ClueLv2Schema = z.object({
  zhCharCount: z.number().int().positive(),
  enCharCount: z.number().int().positive(),
  generation: GenerationSchema,
  regionZh: z.string().min(1),
  regionEn: z.string().min(1),
});
export type ClueLv2 = z.infer<typeof ClueLv2Schema>;

export const ClueLv3Schema = z.object({
  bst: z.number().int().positive(),
  stats: z.array(RevealedStatSchema).min(2),
});
export type ClueLv3 = z.infer<typeof ClueLv3Schema>;

export const ClueLv4Schema = z.object({
  types: z.array(PokemonTypeSchema).min(1),
  typesZh: z.array(z.string().min(1)).min(1),
  genusZh: z.string().min(1),
  genusEn: z.string().min(1),
});
export type ClueLv4 = z.infer<typeof ClueLv4Schema>;

export const ClueLv5Schema = z.object({
  flavorTextZh: z.string().nullable(),
  flavorTextEn: z.string().nullable(),
  extraStats: z.array(RevealedStatSchema).min(1),
});
export type ClueLv5 = z.infer<typeof ClueLv5Schema>;

export const ClueLv6FallbackSchema = z.object({
  debutGames: z.array(z.string().min(1)),
  abilities: z.array(z.string().min(1)),
  evolutionHintZh: z.string().min(1),
});
export type ClueLv6Fallback = z.infer<typeof ClueLv6FallbackSchema>;

export const ClueLv6Schema = z.object({
  hasMediaAppearances: z.boolean(),
  mediaAppearances: z.array(MediaAppearanceSchema),
  fallback: ClueLv6FallbackSchema.nullable(),
  enInitial: z.string().min(1).max(2),
  evolutionHintZh: z.string().min(1),
  extraHints: z.array(z.string().min(1)).optional(),
});
export type ClueLv6 = z.infer<typeof ClueLv6Schema>;

/**
 * Only unlocked levels may be present. Locked levels MUST remain omitted
 * from serialized JSON responses to prevent client-side spoilers.
 */
export const SessionCluesSchema = z.object({
  lv2: ClueLv2Schema.optional(),
  lv3: ClueLv3Schema.optional(),
  lv4: ClueLv4Schema.optional(),
  lv5: ClueLv5Schema.optional(),
  lv6: ClueLv6Schema.optional(),
});
export type SessionClues = z.infer<typeof SessionCluesSchema>;

export const GuessActionSchema = z.enum(['guess', 'hint']);
export type GuessAction = z.infer<typeof GuessActionSchema>;

export const GuessRecordSchema = z.object({
  step: z.number().int().min(1).max(6),
  action: GuessActionSchema,
  guessedSlug: PokemonSlugSchema.optional(),
  guessedNameZh: z.string().optional(),
  guessedNameEn: z.string().optional(),
  guessedDexNumber: z.number().int().positive().optional(),
  isCorrect: z.boolean(),
  at: z.string(),
});
export type GuessRecord = z.infer<typeof GuessRecordSchema>;

export const SessionAnswerSchema = z.object({
  slug: PokemonSlugSchema,
  dexNumber: z.number().int().positive(),
  generation: GenerationSchema,
  regionZh: z.string(),
  regionEn: z.string(),
  nameZhHans: z.string(),
  nameZhHant: z.string(),
  nameEn: z.string(),
  genusZh: z.string(),
  genusEn: z.string(),
  types: z.array(PokemonTypeSchema),
  typesZh: z.array(z.string()),
  stats: BaseStatsSchema,
  abilities: z.array(z.string()),
  debutGames: z.array(z.string()),
  evolutionHintZh: z.string(),
  flavorTextZh: z.string().nullable(),
  flavorTextEn: z.string().nullable(),
  mediaAppearances: z.array(MediaAppearanceSchema),
  revealImageUrl: z.string().min(1),
});
export type SessionAnswer = z.infer<typeof SessionAnswerSchema>;

export const GameSessionResponseSchema = z.object({
  id: z.string().min(1),
  mode: GameModeSchema,
  dateKey: DateKeySchema.nullable(),
  difficulty: DifficultySchema,
  generations: z.array(GenerationSchema).min(1),
  status: SessionStatusSchema,
  currentStep: z.number().int().min(1).max(6),
  maxSteps: z.number().int().min(1).max(6),
  remainingTries: z.number().int().min(0).max(6),
  stagePlan: z.array(StagePlanStepSchema).min(1),
  currentPotentialScore: z.number().int().nonnegative(),
  score: z.number().int().nonnegative(),
  hardcoreTransform: HardcoreTransformSchema,
  imageUrl: z.string().min(1),
  clues: SessionCluesSchema,
  guesses: z.array(GuessRecordSchema),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  streak: z.number().int().nonnegative().optional(),
  answer: SessionAnswerSchema.optional(),
});
export type GameSessionResponse = z.infer<typeof GameSessionResponseSchema>;

export const CreateSessionRequestSchema = z.object({
  mode: GameModeSchema,
  difficulty: DifficultySchema.default('normal'),
  generations: z.array(GenerationSchema).min(1).max(9).optional(),
});
export type CreateSessionRequest = z.infer<typeof CreateSessionRequestSchema>;

export const SubmitGuessRequestSchema = z.object({
  pokemonSlug: PokemonSlugSchema,
});
export type SubmitGuessRequest = z.infer<typeof SubmitGuessRequestSchema>;
