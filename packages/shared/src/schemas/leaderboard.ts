import { z } from 'zod';
import { DateKeySchema } from './common.js';

export const LeaderboardScopeSchema = z.enum(['guild', 'all']);
export type LeaderboardScope = z.infer<typeof LeaderboardScopeSchema>;

export const DailyLeaderboardEntrySchema = z.object({
  rank: z.number().int().positive(),
  discordId: z.string().min(1),
  displayName: z.string().min(1),
  displayAvatarUrl: z.string().nullable(),
  isGuildMember: z.boolean(),
  score: z.number().int().nonnegative(),
  stepsUsed: z.number().int().positive(),
  maxSteps: z.number().int().positive(),
  durationMs: z.number().int().nonnegative(),
  status: z.enum(['won', 'lost']),
  finishedAt: z.string(),
});
export type DailyLeaderboardEntry = z.infer<typeof DailyLeaderboardEntrySchema>;

export const DailyLeaderboardResponseSchema = z.object({
  dateKey: DateKeySchema,
  scope: LeaderboardScopeSchema,
  entries: z.array(DailyLeaderboardEntrySchema),
});
export type DailyLeaderboardResponse = z.infer<typeof DailyLeaderboardResponseSchema>;

export const EndlessLeaderboardEntrySchema = z.object({
  rank: z.number().int().positive(),
  discordId: z.string().min(1),
  displayName: z.string().min(1),
  displayAvatarUrl: z.string().nullable(),
  isGuildMember: z.boolean(),
  endlessMaxStreak: z.number().int().nonnegative(),
  endlessStreak: z.number().int().nonnegative(),
  totalScore: z.number().int().nonnegative(),
  bestScore: z.number().int().nonnegative(),
  endlessWon: z.number().int().nonnegative(),
  endlessPlayed: z.number().int().nonnegative(),
});
export type EndlessLeaderboardEntry = z.infer<typeof EndlessLeaderboardEntrySchema>;

export const EndlessLeaderboardResponseSchema = z.object({
  scope: LeaderboardScopeSchema,
  entries: z.array(EndlessLeaderboardEntrySchema),
});
export type EndlessLeaderboardResponse = z.infer<typeof EndlessLeaderboardResponseSchema>;
