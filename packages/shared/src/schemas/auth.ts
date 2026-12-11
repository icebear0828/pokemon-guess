import { z } from 'zod';
import {
  DateKeySchema,
  DifficultySchema,
  GameModeSchema,
  PokemonSlugSchema,
  SessionStatusSchema,
} from './common.js';

export const AuthUserSchema = z.object({
  discordId: z.string().min(1),
  username: z.string().min(1),
  globalName: z.string().nullable(),
  guildNick: z.string().nullable(),
  displayName: z.string().min(1),
  avatarUrl: z.string().nullable(),
  guildAvatarUrl: z.string().nullable(),
  displayAvatarUrl: z.string().nullable(),
  isGuildMember: z.boolean(),
  isAdmin: z.boolean(),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export const AuthMeResponseSchema = z.object({
  user: AuthUserSchema.nullable(),
  oauthConfigured: z.boolean(),
});
export type AuthMeResponse = z.infer<typeof AuthMeResponseSchema>;

export const UserStatsSchema = z.object({
  discordId: z.string().min(1),
  dailyPlayed: z.number().int().nonnegative(),
  dailyWon: z.number().int().nonnegative(),
  dailyStreak: z.number().int().nonnegative(),
  dailyMaxStreak: z.number().int().nonnegative(),
  dailyLastDate: DateKeySchema.nullable(),
  endlessPlayed: z.number().int().nonnegative(),
  endlessWon: z.number().int().nonnegative(),
  endlessStreak: z.number().int().nonnegative(),
  endlessMaxStreak: z.number().int().nonnegative(),
  totalScore: z.number().int().nonnegative(),
  bestScore: z.number().int().nonnegative(),
});
export type UserStats = z.infer<typeof UserStatsSchema>;

export const RecentSessionItemSchema = z.object({
  id: z.string().min(1),
  mode: GameModeSchema,
  dateKey: DateKeySchema.nullable(),
  difficulty: DifficultySchema,
  status: SessionStatusSchema,
  score: z.number().int().nonnegative(),
  stepsUsed: z.number().int().nonnegative(),
  maxSteps: z.number().int().positive(),
  pokemonNameZh: z.string().optional(),
  pokemonSlug: PokemonSlugSchema.optional(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type RecentSessionItem = z.infer<typeof RecentSessionItemSchema>;

export const MeStatsResponseSchema = z.object({
  stats: UserStatsSchema,
  recentSessions: z.array(RecentSessionItemSchema),
});
export type MeStatsResponse = z.infer<typeof MeStatsResponseSchema>;
