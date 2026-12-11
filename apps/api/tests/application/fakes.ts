import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type {
  DateKey,
  GameMode,
  ImportPackManifest,
  LeaderboardScope,
  MediaAppearanceSeedEntry,
  PokemonBaseRecord,
  PokemonOverrideRecord,
} from '@pokemon/shared';
import {
  PokemonEntry,
  type AssetContentType,
  type AssetObject,
  type AssetPutResult,
  type AssetStoragePort,
  type BatchOverridePatchItem,
  type CatalogListFilter,
  type CatalogSearchIndexResult,
  type ImageInspectionResult,
  type ImageValidatorPort,
  type MediaSeedLoadOptions,
  type MediaSeedLoadResult,
  type MediaSeedSourcePort,
  type OverridePatchInput,
  type PackSourcePort,
  type PokeApiDownloadedArtwork,
  type PokeApiFetchedPokemon,
  type PokeApiSourcePort,
  type PokemonCatalogRepository,
  type PokemonDetailRecord,
  type SearchIndexFilter,
} from '../../src/domain/catalog/index.js';
import type {
  CacheInvalidationTarget,
  DailyChallenge,
  DailyChallengeRepository,
  DailySessionWithUser,
  GameSession,
  GameSessionRepository,
  ImageMaskRendererPort,
  MaskRenderOptions,
  MaskRenderResult,
  RecentSessionRecord,
  SessionActor,
} from '../../src/domain/game/index.js';
import type {
  AuthSession,
  AuthSessionRepository,
  AuthSessionWithUser,
  DiscordOAuthPort,
  DiscordOAuthProfile,
  DiscordUser,
  UserRepository,
} from '../../src/domain/identity/index.js';
import {
  PlayerStats,
  type PlayerStatsRepository,
  type PlayerStatsWithUser,
} from '../../src/domain/ranking/index.js';
import type {
  ClockPort,
  HmacSignerPort,
  IdGeneratorPort,
} from '../../src/domain/shared/index.js';

export class FixedClock implements ClockPort {
  private current: Date;

  constructor(iso: string) {
    this.current = new Date(iso);
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }

  setIso(iso: string): void {
    this.current = new Date(iso);
  }
}

export class PredictableIdGen implements IdGeneratorPort {
  private counter = 0;

  nextUuid(): string {
    this.counter += 1;
    return `00000000-0000-4000-8000-${String(this.counter).padStart(12, '0')}`;
  }

  randomHex(byteLength: number): string {
    this.counter += 1;
    return createHash('sha256')
      .update(`hex:${this.counter}`)
      .digest('hex')
      .slice(0, byteLength * 2);
  }

  randomBase64Url(byteLength: number): string {
    this.counter += 1;
    return createHash('sha256')
      .update(`b64:${this.counter}`)
      .digest('base64url')
      .slice(0, Math.ceil((byteLength * 4) / 3));
  }

  randomInt(maxExclusive: number): number {
    if (maxExclusive <= 1) return 0;
    this.counter += 1;
    return this.counter % maxExclusive;
  }
}

export const testCryptoSigner: HmacSignerPort = {
  hmacSha256Hex: (secret, message) => createHmac('sha256', secret).update(message).digest('hex'),
  hmacSha256Uint32: (secret, message) =>
    createHmac('sha256', secret).update(message).digest().readUInt32BE(0),
  sha256Hex: (data) => createHash('sha256').update(data).digest('hex'),
  sha256Uint32: (message) => createHash('sha256').update(message).digest().readUInt32BE(0),
  constantTimeEqual: (a, b) => {
    const ab = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    if (ab.length !== bb.length) return false;
    return timingSafeEqual(ab, bb);
  },
};

export function makePokemonBase(overrides: Partial<PokemonBaseRecord> = {}): PokemonBaseRecord {
  return {
    slug: 'pikachu',
    dexNumber: 25,
    formKey: 'default',
    isDefaultForm: true,
    generation: 1,
    regionZh: '关都地区',
    regionEn: 'Kanto',
    nameZhHans: '皮卡丘',
    nameZhHant: '皮卡丘',
    nameEn: 'Pikachu',
    pinyin: 'pikaqiu',
    pinyinInitials: 'pkq',
    aliases: ['比卡超'],
    genusZh: '鼠宝可梦',
    genusEn: 'Mouse Pokémon',
    types: ['electric'],
    stats: { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90, bst: 320 },
    abilities: ['静电'],
    debutGames: ['红', '绿'],
    evolutionHintZh: '可进化为雷丘',
    flavorTextsZh: ['皮卡丘脸颊上有电力袋。'],
    flavorTextsEn: ['Pikachu stores electricity in its cheeks.'],
    baseAssetKey: 'base/pikachu.png',
    syncedAt: '2026-12-11T00:00:00.000Z',
    ...overrides,
  };
}

export class InMemoryCatalogRepo implements PokemonCatalogRepository {
  readonly baseMap = new Map<string, PokemonBaseRecord>();
  readonly overrideMap = new Map<string, PokemonOverrideRecord>();
  failNextBatch = false;

  async findBySlug(slug: string): Promise<PokemonEntry | null> {
    const base = this.baseMap.get(slug);
    if (!base) return null;
    return PokemonEntry.compose(base, this.overrideMap.get(slug) ?? null);
  }

  async findDetailBySlug(slug: string): Promise<PokemonDetailRecord | null> {
    const base = this.baseMap.get(slug);
    if (!base) return null;
    const override = this.overrideMap.get(slug) ?? null;
    const entry = PokemonEntry.compose(base, override);
    return { base, override, merged: entry.toMergedRecord() };
  }

  async findByDexNumber(dexNumber: number, defaultFormOnly = true): Promise<PokemonEntry | null> {
    for (const base of this.baseMap.values()) {
      if (base.dexNumber === dexNumber && (!defaultFormOnly || base.isDefaultForm)) {
        return PokemonEntry.compose(base, this.overrideMap.get(base.slug) ?? null);
      }
    }
    return null;
  }

  async listPlayable(filter?: CatalogListFilter): Promise<PokemonEntry[]> {
    const out: PokemonEntry[] = [];
    for (const base of this.baseMap.values()) {
      if (filter?.defaultFormOnly && !base.isDefaultForm) continue;
      if (filter?.generations && !filter.generations.includes(base.generation)) continue;
      const entry = PokemonEntry.compose(base, this.overrideMap.get(base.slug) ?? null);
      if (filter?.onlyEnabled !== false && !entry.isPlayable()) continue;
      out.push(entry);
    }
    return out.sort((a, b) => a.dexNumber - b.dexNumber);
  }

  async getSearchIndex(filter?: SearchIndexFilter): Promise<CatalogSearchIndexResult> {
    const entries = await this.listPlayable({
      onlyEnabled: filter?.onlyEnabled ?? true,
      defaultFormOnly: filter?.defaultFormOnly,
    });
    const items = entries.map((e) => e.toSearchItem());
    const etag = `"${testCryptoSigner.sha256Hex(JSON.stringify(items)).slice(0, 24)}"`;
    return { items, etag };
  }

  async count(filter?: CatalogListFilter): Promise<number> {
    return (await this.listPlayable(filter)).length;
  }

  async upsertBase(record: PokemonBaseRecord): Promise<void> {
    this.baseMap.set(record.slug, record);
  }

  async upsertBaseMany(records: readonly PokemonBaseRecord[]): Promise<number> {
    for (const r of records) {
      this.baseMap.set(r.slug, r);
    }
    return records.length;
  }

  async upsertOverride(
    slug: string,
    patch: OverridePatchInput,
    updatedBy: string,
  ): Promise<PokemonOverrideRecord> {
    const existing = this.overrideMap.get(slug);
    const next: PokemonOverrideRecord = {
      slug,
      enabled: patch.enabled !== undefined ? patch.enabled : (existing?.enabled ?? true),
      customNames:
        patch.customNames !== undefined ? patch.customNames : (existing?.customNames ?? null),
      customAliases:
        patch.customAliases !== undefined
          ? patch.customAliases
            ? [...patch.customAliases]
            : null
          : (existing?.customAliases ?? null),
      customLoreZh:
        patch.customLoreZh !== undefined ? patch.customLoreZh : (existing?.customLoreZh ?? null),
      mediaAppearances:
        patch.mediaAppearances !== undefined
          ? patch.mediaAppearances
            ? [...patch.mediaAppearances]
            : null
          : (existing?.mediaAppearances ?? null),
      customExtraHints:
        patch.customExtraHints !== undefined
          ? patch.customExtraHints
            ? [...patch.customExtraHints]
            : null
          : (existing?.customExtraHints ?? null),
      customAssetKey:
        patch.customAssetKey !== undefined
          ? patch.customAssetKey
          : (existing?.customAssetKey ?? null),
      revealRegions:
        patch.revealRegions !== undefined
          ? patch.revealRegions
          : (existing?.revealRegions ?? null),
      updatedBy,
      updatedAt: new Date().toISOString(),
    };
    this.overrideMap.set(slug, next);
    return next;
  }

  async batchUpsertOverrides(
    items: readonly BatchOverridePatchItem[],
    updatedBy: string,
  ): Promise<PokemonOverrideRecord[]> {
    if (this.failNextBatch) {
      this.failNextBatch = false;
      throw new Error('Simulated DB transaction failure');
    }
    const results: PokemonOverrideRecord[] = [];
    for (const item of items) {
      results.push(await this.upsertOverride(item.slug, item, updatedBy));
    }
    return results;
  }

  async setCustomAssetKey(
    slug: string,
    customAssetKey: string | null,
    updatedBy: string,
  ): Promise<PokemonOverrideRecord> {
    return this.upsertOverride(slug, { customAssetKey }, updatedBy);
  }

  async deleteOverride(slug: string): Promise<boolean> {
    return this.overrideMap.delete(slug);
  }

  async applyMediaSeedEntries(
    entries: readonly MediaAppearanceSeedEntry[],
    options?: MediaSeedLoadOptions,
  ): Promise<MediaSeedLoadResult> {
    let matchedInBase = 0;
    let inserted = 0;
    let updated = 0;
    let skippedAdminOverrides = 0;
    let skippedMissingBase = 0;

    for (const entry of entries) {
      if (!this.baseMap.has(entry.slug)) {
        skippedMissingBase += 1;
        continue;
      }
      matchedInBase += 1;
      const existing = this.overrideMap.get(entry.slug);
      if (!existing) {
        await this.upsertOverride(entry.slug, { mediaAppearances: entry.mediaAppearances }, 'seed');
        inserted += 1;
      } else if (existing.updatedBy === 'seed' || options?.overwriteNonSeed) {
        await this.upsertOverride(
          entry.slug,
          { mediaAppearances: entry.mediaAppearances },
          existing.updatedBy,
        );
        updated += 1;
      } else {
        skippedAdminOverrides += 1;
      }
    }

    return {
      totalInSeed: entries.length,
      matchedInBase,
      inserted,
      updated,
      skippedAdminOverrides,
      skippedMissingBase,
    };
  }
}

export class InMemoryAssetStorage implements AssetStoragePort {
  readonly store = new Map<string, AssetObject>();

  async get(assetKey: string): Promise<AssetObject | null> {
    return this.store.get(assetKey) ?? null;
  }

  async put(
    assetKey: string,
    data: Buffer,
    contentType: AssetContentType,
  ): Promise<AssetPutResult> {
    const etag = testCryptoSigner.sha256Hex(data).slice(0, 32);
    this.store.set(assetKey, { buffer: Buffer.from(data), etag, contentType });
    return { assetKey, etag };
  }

  async delete(assetKey: string): Promise<void> {
    this.store.delete(assetKey);
  }

  async exists(assetKey: string): Promise<boolean> {
    return this.store.has(assetKey);
  }
}

export class InMemoryGameSessionRepo implements GameSessionRepository {
  readonly store = new Map<string, GameSession>();

  constructor(
    private readonly users?: InMemoryUserRepo,
    private readonly catalog?: InMemoryCatalogRepo,
  ) {}

  async findById(id: string): Promise<GameSession | null> {
    return this.store.get(id) ?? null;
  }

  async findDailyForActor(actor: SessionActor, dateKey: DateKey): Promise<GameSession | null> {
    for (const session of this.store.values()) {
      if (session.mode !== 'daily' || session.dateKey !== dateKey) continue;
      if (actor.userId !== null && session.userId === actor.userId) return session;
      if (actor.userId === null && actor.guestToken !== null && session.guestToken === actor.guestToken) {
        return session;
      }
    }
    return null;
  }

  async findLastEndlessSlugForActor(actor: SessionActor): Promise<string | null> {
    const matching = Array.from(this.store.values())
      .filter((s) => {
        if (s.mode !== 'endless') return false;
        if (actor.userId !== null) return s.userId === actor.userId;
        return actor.guestToken !== null && s.guestToken === actor.guestToken;
      })
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    return matching[0]?.pokemonSlug ?? null;
  }

  async computeGuestStreak(guestToken: string, mode: GameMode): Promise<number> {
    const recent = Array.from(this.store.values())
      .filter((s) => s.guestToken === guestToken && s.mode === mode)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    let streak = 0;
    for (const s of recent) {
      if (s.status === 'playing') continue;
      if (s.status === 'won') streak += 1;
      else break;
    }
    return streak;
  }

  async save(session: GameSession): Promise<void> {
    this.store.set(session.id, session);
  }

  async listFinishedDailyWithUsers(
    dateKey: DateKey,
    scope: LeaderboardScope,
  ): Promise<readonly DailySessionWithUser[]> {
    const out: DailySessionWithUser[] = [];
    for (const session of this.store.values()) {
      if (
        session.mode !== 'daily' ||
        session.dateKey !== dateKey ||
        !session.isFinished() ||
        session.userId === null
      ) {
        continue;
      }
      const user = this.users?.store.get(session.userId);
      if (!user) continue;
      if (scope === 'guild' && !user.isGuildMember) continue;
      out.push({ session, user });
    }
    return out;
  }

  async listRecentForUser(
    discordId: string,
    limit: number,
  ): Promise<readonly RecentSessionRecord[]> {
    return Array.from(this.store.values())
      .filter((s) => s.userId === discordId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, limit)
      .map((session) => ({
        session,
        pokemonNameZh: this.catalog?.baseMap.get(session.pokemonSlug)?.nameZhHans ?? null,
      }));
  }
}

export class InMemoryDailyChallengeRepo implements DailyChallengeRepository {
  readonly store = new Map<DateKey, DailyChallenge>();

  async findByDateKey(dateKey: DateKey): Promise<DailyChallenge | null> {
    return this.store.get(dateKey) ?? null;
  }

  async findRecentSlugs(
    startDateKeyInclusive: DateKey,
    endDateKeyExclusive: DateKey,
  ): Promise<readonly string[]> {
    const out: string[] = [];
    for (const challenge of this.store.values()) {
      if (
        challenge.dateKey >= startDateKeyInclusive &&
        challenge.dateKey < endDateKeyExclusive
      ) {
        out.push(challenge.pokemonSlug);
      }
    }
    return out;
  }

  async insertIfAbsent(challenge: DailyChallenge): Promise<DailyChallenge> {
    const existing = this.store.get(challenge.dateKey);
    if (existing) return existing;
    this.store.set(challenge.dateKey, challenge);
    return challenge;
  }

  async upsert(challenge: DailyChallenge): Promise<DailyChallenge> {
    this.store.set(challenge.dateKey, challenge);
    return challenge;
  }
}

export class InMemoryUserRepo implements UserRepository {
  readonly store = new Map<string, DiscordUser>();

  async findByDiscordId(discordId: string): Promise<DiscordUser | null> {
    return this.store.get(discordId) ?? null;
  }

  async upsert(user: DiscordUser): Promise<DiscordUser> {
    this.store.set(user.discordId, user);
    return user;
  }
}

export class InMemoryAuthSessionRepo implements AuthSessionRepository {
  readonly store = new Map<string, AuthSession>();

  constructor(private readonly users: InMemoryUserRepo) {}

  async create(session: AuthSession): Promise<void> {
    this.store.set(session.id, session);
  }

  async findWithUserById(hashedId: string): Promise<AuthSessionWithUser | null> {
    const session = this.store.get(hashedId);
    if (!session) return null;
    const user = this.users.store.get(session.discordId);
    if (!user) return null;
    return { session, user };
  }

  async deleteById(hashedId: string): Promise<void> {
    this.store.delete(hashedId);
  }
}

export class InMemoryPlayerStatsRepo implements PlayerStatsRepository {
  readonly store = new Map<string, PlayerStats>();

  constructor(private readonly users?: InMemoryUserRepo) {}

  async findByDiscordId(discordId: string): Promise<PlayerStats | null> {
    return this.store.get(discordId) ?? null;
  }

  async ensureExists(discordId: string, now: Date): Promise<void> {
    if (!this.store.has(discordId)) {
      this.store.set(discordId, PlayerStats.createEmpty(discordId, now));
    }
  }

  async save(stats: PlayerStats): Promise<void> {
    this.store.set(stats.discordId, stats);
  }

  async listForEndlessLeaderboard(
    scope: LeaderboardScope,
  ): Promise<readonly PlayerStatsWithUser[]> {
    const out: PlayerStatsWithUser[] = [];
    for (const stats of this.store.values()) {
      const user = this.users?.store.get(stats.discordId);
      if (!user) continue;
      if (scope === 'guild' && !user.isGuildMember) continue;
      out.push({ stats, user });
    }
    return out;
  }
}

export class FakeImageMaskRenderer implements ImageMaskRendererPort {
  readonly invalidatedTargets: CacheInvalidationTarget[] = [];

  async render(options: MaskRenderOptions): Promise<MaskRenderResult> {
    // Deliberately include slug in raw internal cacheKey so tests prove GetSessionImageUseCase strips it!
    const cacheKey = `${options.slug ?? 'unknown'}__${options.assetEtag.slice(0, 12)}__${options.maskMode}`;
    return {
      buffer: Buffer.from(`png:${cacheKey}:${options.transform ?? 'none'}`),
      contentType: 'image/png',
      cacheKey,
      fromCache: false,
    };
  }

  async invalidateForAsset(target: CacheInvalidationTarget): Promise<number> {
    this.invalidatedTargets.push(target);
    return 1;
  }
}

export class FakeImageValidator implements ImageValidatorPort {
  constructor(
    private readonly inspector: (buf: Buffer) => ImageInspectionResult | null = (buf) => {
      if (buf.subarray(0, 4).toString('ascii') === 'PNG!') {
        return { contentType: 'image/png', width: 256, height: 256 };
      }
      if (buf.subarray(0, 4).toString('ascii') === 'SMAL') {
        return { contentType: 'image/png', width: 8, height: 8 };
      }
      return null;
    },
  ) {}

  async inspect(buffer: Buffer): Promise<ImageInspectionResult | null> {
    return this.inspector(buffer);
  }
}

export class FakeDiscordOAuth implements DiscordOAuthPort {
  constructor(
    public configured: boolean,
    public profile: DiscordOAuthProfile,
  ) {}

  isConfigured(): boolean {
    return this.configured;
  }

  buildAuthorizeUrl(state: string): string {
    return `https://discord.com/api/oauth2/authorize?state=${state}`;
  }

  async exchangeCodeForProfile(_code: string): Promise<DiscordOAuthProfile> {
    return this.profile;
  }
}

export class FakePackSource implements PackSourcePort {
  constructor(
    private readonly manifest: ImportPackManifest,
    private readonly files: ReadonlyMap<string, Buffer>,
  ) {}

  async readManifest(_packDir: string): Promise<ImportPackManifest> {
    return this.manifest;
  }

  async readImageFile(_packDir: string, assetFile: string): Promise<Buffer> {
    const buf = this.files.get(assetFile);
    if (!buf) {
      throw new Error(`Missing image ${assetFile}`);
    }
    return buf;
  }
}

export class FakePokeApiSource implements PokeApiSourcePort {
  readonly fetchedIds: number[] = [];
  readonly downloadedUrls: string[] = [];

  constructor(
    private readonly recordsByDex: ReadonlyMap<number, PokeApiFetchedPokemon>,
    private readonly failIds: ReadonlySet<number> = new Set(),
  ) {}

  async fetchPokemonByDexId(dexId: number): Promise<PokeApiFetchedPokemon> {
    this.fetchedIds.push(dexId);
    if (this.failIds.has(dexId)) {
      throw new Error(`Simulated fetch failure for #${dexId}`);
    }
    const found = this.recordsByDex.get(dexId);
    if (!found) {
      throw new Error(`Missing fake record for #${dexId}`);
    }
    return found;
  }

  async downloadArtwork(artworkUrl: string): Promise<PokeApiDownloadedArtwork> {
    this.downloadedUrls.push(artworkUrl);
    return {
      buffer: Buffer.from(`PNG!artwork:${artworkUrl}`),
      contentType: 'image/png',
    };
  }
}

export class FakeMediaSeedSource implements MediaSeedSourcePort {
  constructor(private readonly entries: readonly MediaAppearanceSeedEntry[]) {}

  async loadEntries(_seedPath?: string): Promise<readonly MediaAppearanceSeedEntry[]> {
    return this.entries;
  }
}
