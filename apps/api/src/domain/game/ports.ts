import type {
  DateKey,
  GameMode,
  HardcoreTransform,
  LeaderboardScope,
  MaskMode,
  RevealRegions,
} from '@pokemon/shared';
import type { DiscordUser } from '../identity/DiscordUser.js';
import type { DailyChallenge } from './DailyChallenge.js';
import type { GameSession, SessionActor } from './GameSession.js';

export interface DailySessionWithUser {
  readonly session: GameSession;
  readonly user: DiscordUser;
}

export interface RecentSessionRecord {
  readonly session: GameSession;
  readonly pokemonNameZh: string | null;
}

export interface GameSessionRepository {
  findById(id: string): Promise<GameSession | null>;
  findDailyForActor(actor: SessionActor, dateKey: DateKey): Promise<GameSession | null>;
  findLastEndlessSlugForActor(actor: SessionActor): Promise<string | null>;
  computeGuestStreak(guestToken: string, mode: GameMode): Promise<number>;
  save(session: GameSession): Promise<void>;
  listFinishedDailyWithUsers(
    dateKey: DateKey,
    scope: LeaderboardScope,
  ): Promise<readonly DailySessionWithUser[]>;
  listRecentForUser(discordId: string, limit: number): Promise<readonly RecentSessionRecord[]>;
}

export interface DailyChallengeRepository {
  findByDateKey(dateKey: DateKey): Promise<DailyChallenge | null>;
  findRecentSlugs(
    startDateKeyInclusive: DateKey,
    endDateKeyExclusive: DateKey,
  ): Promise<readonly string[]>;
  insertIfAbsent(challenge: DailyChallenge): Promise<DailyChallenge>;
  upsert(challenge: DailyChallenge): Promise<DailyChallenge>;
}

export interface MaskRenderOptions {
  readonly slug?: string;
  readonly assetKey: string;
  readonly assetEtag: string;
  readonly sourceBuffer: Buffer;
  readonly maskMode: MaskMode;
  readonly maskSeed: string;
  readonly transform?: HardcoreTransform;
  readonly revealRegions?: RevealRegions | null;
}

export interface MaskRenderResult {
  readonly buffer: Buffer;
  readonly contentType: 'image/png';
  readonly cacheKey: string;
  readonly fromCache: boolean;
}

export interface CacheInvalidationTarget {
  readonly slug?: string;
  readonly assetKey?: string;
  readonly assetEtag?: string;
}

export interface ImageMaskRendererPort {
  render(options: MaskRenderOptions): Promise<MaskRenderResult>;
  invalidateForAsset(target: CacheInvalidationTarget): Promise<number>;
}
