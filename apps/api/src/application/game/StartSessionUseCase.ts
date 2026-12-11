import {
  ALL_GENERATIONS,
  type CreateSessionRequest,
  type DateKey,
  type GameSessionResponse,
  type Generation,
} from '@pokemon/shared';
import type { PokemonCatalogRepository } from '../../domain/catalog/ports.js';
import { DailyChallenge } from '../../domain/game/DailyChallenge.js';
import {
  DAILY_LOOKBACK_DAYS,
  DailySelectionPolicy,
} from '../../domain/game/DailySelectionPolicy.js';
import { GameSession, type SessionActor } from '../../domain/game/GameSession.js';
import { HardcoreTransformPolicy } from '../../domain/game/HardcoreTransformPolicy.js';
import type {
  DailyChallengeRepository,
  GameSessionRepository,
} from '../../domain/game/ports.js';
import type { PlayerStatsRepository } from '../../domain/ranking/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';
import type { ClockPort, HmacSignerPort, IdGeneratorPort } from '../../domain/shared/ports.js';
import { presentGameSession, resolveSessionStreak } from './sessionPresenter.js';

export interface StartSessionUseCaseDeps {
  readonly catalog: PokemonCatalogRepository;
  readonly sessions: GameSessionRepository;
  readonly dailyChallenges: DailyChallengeRepository;
  readonly playerStats: PlayerStatsRepository;
  readonly clock: ClockPort;
  readonly idGen: IdGeneratorPort;
  readonly signer: HmacSignerPort;
  readonly dailySecret: string;
}

export interface StartSessionOutput {
  readonly session: GameSessionResponse;
  readonly created: boolean;
}

function normalizeGenerations(input?: readonly Generation[]): Generation[] {
  if (!input || input.length === 0) {
    return [...ALL_GENERATIONS];
  }
  const unique = Array.from(new Set(input));
  unique.sort((a, b) => a - b);
  return unique;
}

export class StartSessionUseCase {
  constructor(private readonly deps: StartSessionUseCaseDeps) {}

  async getOrCreateDailyChallenge(dateKey: DateKey): Promise<DailyChallenge> {
    const existing = await this.deps.dailyChallenges.findByDateKey(dateKey);
    if (existing) {
      return existing;
    }

    let pool = await this.deps.catalog.listPlayable({
      onlyEnabled: true,
      defaultFormOnly: true,
    });
    if (pool.length === 0) {
      pool = await this.deps.catalog.listPlayable({ onlyEnabled: true });
    }

    const lookbackStart = DailySelectionPolicy.shiftDateKey(dateKey, -DAILY_LOOKBACK_DAYS);
    const recentList = await this.deps.dailyChallenges.findRecentSlugs(lookbackStart, dateKey);
    const recentSlugs = new Set(recentList);

    const chosen = DailySelectionPolicy.selectDailyPokemon({
      pool,
      recentSlugs,
      dateKey,
      dailySecret: this.deps.dailySecret,
      signer: this.deps.signer,
    });

    const maskSeed = DailySelectionPolicy.computeDailyMaskSeed(
      this.deps.signer,
      this.deps.dailySecret,
      dateKey,
      chosen.slug,
    );

    const challenge = DailyChallenge.create({
      dateKey,
      pokemonSlug: chosen.slug,
      maskSeed,
      now: this.deps.clock.now(),
    });

    return this.deps.dailyChallenges.insertIfAbsent(challenge);
  }

  async execute(actor: SessionActor, input: CreateSessionRequest): Promise<StartSessionOutput> {
    if (input.mode === 'daily') {
      const dateKey = DailySelectionPolicy.getShanghaiDateKey(this.deps.clock.now());

      if (actor.userId !== null || actor.guestToken !== null) {
        const existing = await this.deps.sessions.findDailyForActor(actor, dateKey);
        if (existing) {
          const pokemon = await this.deps.catalog.findBySlug(existing.pokemonSlug);
          if (!pokemon) {
            throw new DomainError('INTERNAL', 'SESSION_POKEMON_MISSING', '对局关联的宝可梦数据不存在');
          }
          const streak = await resolveSessionStreak(
            existing,
            this.deps.sessions,
            this.deps.playerStats,
          );
          return {
            session: presentGameSession({
              session: existing,
              pokemon,
              streak,
              signer: this.deps.signer,
            }),
            created: false,
          };
        }
      }

      const challenge = await this.getOrCreateDailyChallenge(dateKey);
      const pokemon = await this.deps.catalog.findBySlug(challenge.pokemonSlug);
      if (!pokemon) {
        throw new DomainError('INTERNAL', 'DAILY_POKEMON_MISSING', '今日挑战宝可梦数据缺失');
      }

      const session = GameSession.start({
        id: this.deps.idGen.nextUuid(),
        mode: 'daily',
        dateKey,
        difficulty: 'normal',
        actor,
        pokemonSlug: pokemon.slug,
        maskSeed: challenge.maskSeed,
        hardcoreTransform: 'none',
        clock: this.deps.clock,
      });

      await this.deps.sessions.save(session);
      const streak = await resolveSessionStreak(
        session,
        this.deps.sessions,
        this.deps.playerStats,
      );

      return {
        session: presentGameSession({
          session,
          pokemon,
          streak,
          signer: this.deps.signer,
        }),
        created: true,
      };
    }

    // Endless / Free Play mode
    const generations = normalizeGenerations(input.generations);
    let pool = await this.deps.catalog.listPlayable({
      generations,
      onlyEnabled: true,
      defaultFormOnly: true,
    });
    if (pool.length === 0) {
      pool = await this.deps.catalog.listPlayable({ generations, onlyEnabled: true });
    }
    if (pool.length === 0) {
      throw new DomainError(
        'VALIDATION',
        'NO_POKEMON_IN_FILTER',
        '当前选择的世代范围内暂无可用宝可梦，请扩大世代筛选范围。',
      );
    }

    let candidates = pool;
    if (pool.length > 1 && (actor.userId !== null || actor.guestToken !== null)) {
      const lastSlug = await this.deps.sessions.findLastEndlessSlugForActor(actor);
      if (lastSlug) {
        const filtered = pool.filter((entry) => entry.slug !== lastSlug);
        if (filtered.length > 0) {
          candidates = filtered;
        }
      }
    }

    const chosen = candidates[this.deps.idGen.randomInt(candidates.length)]!;
    const maskSeed = this.deps.idGen.randomHex(12);
    const hardcoreTransform = HardcoreTransformPolicy.choose(input.difficulty, this.deps.idGen);

    const session = GameSession.start({
      id: this.deps.idGen.nextUuid(),
      mode: 'endless',
      dateKey: null,
      difficulty: input.difficulty,
      generations,
      actor,
      pokemonSlug: chosen.slug,
      maskSeed,
      hardcoreTransform,
      clock: this.deps.clock,
    });

    await this.deps.sessions.save(session);
    const streak = await resolveSessionStreak(
      session,
      this.deps.sessions,
      this.deps.playerStats,
    );

    return {
      session: presentGameSession({
        session,
        pokemon: chosen,
        streak,
        signer: this.deps.signer,
      }),
      created: true,
    };
  }
}
