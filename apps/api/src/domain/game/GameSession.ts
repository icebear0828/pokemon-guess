import {
  ALL_GENERATIONS,
  calculateScore,
  calculateSessionScore,
  getStagePlan,
  type DateKey,
  type Difficulty,
  type GameMode,
  type Generation,
  type GuessRecord,
  type HardcoreTransform,
  type MaskMode,
  type SessionStatus,
  type StageLevel,
  type StagePlanStep,
} from '@pokemon/shared';
import type { PokemonEntry } from '../catalog/PokemonEntry.js';
import { DomainError } from '../shared/DomainError.js';
import type { ClockPort } from '../shared/ports.js';

export interface SessionActor {
  readonly userId: string | null;
  readonly guestToken: string | null;
}

export interface GameSessionSnapshot {
  readonly id: string;
  readonly mode: GameMode;
  readonly dateKey: DateKey | null;
  readonly difficulty: Difficulty;
  readonly generations: readonly Generation[];
  readonly userId: string | null;
  readonly guestToken: string | null;
  readonly pokemonSlug: string;
  readonly maskSeed: string;
  readonly hardcoreTransform: HardcoreTransform;
  readonly stagePlan: readonly StagePlanStep[];
  readonly currentStep: number;
  readonly guesses: readonly GuessRecord[];
  readonly status: SessionStatus;
  readonly score: number;
  readonly startedAt: string;
  readonly finishedAt: string | null;
}

export interface StartGameSessionParams {
  readonly id: string;
  readonly mode: GameMode;
  readonly dateKey?: DateKey | null;
  readonly difficulty: Difficulty;
  readonly generations?: readonly Generation[];
  readonly actor: SessionActor;
  readonly pokemonSlug: string;
  readonly maskSeed: string;
  readonly hardcoreTransform?: HardcoreTransform;
  readonly clock: ClockPort;
}

export interface GuessOutcome {
  readonly isCorrect: boolean;
  readonly finished: boolean;
  readonly status: SessionStatus;
  readonly score: number;
}

export interface HintOutcome {
  readonly finished: boolean;
  readonly status: SessionStatus;
}

export type ImageStepAccess =
  | { readonly kind: 'reveal'; readonly maskMode: 'reveal' }
  | { readonly kind: 'step'; readonly step: number; readonly maskMode: MaskMode };

export interface SessionMaskRequest {
  readonly pokemonSlug: string;
  readonly maskMode: MaskMode;
  readonly maskSeed: string;
  readonly transform: HardcoreTransform;
}

function normalizeGenerations(input?: readonly Generation[]): Generation[] {
  if (!input || input.length === 0) {
    return [...ALL_GENERATIONS];
  }
  const unique = Array.from(new Set(input));
  unique.sort((a, b) => a - b);
  return unique;
}

/**
 * Aggregate Root governing a single Pokémon guessing session, enforcing:
 * - difficulty stage plans (daily locked to normal)
 * - guess & hint state machine transitions (no guesses after finish, no duplicates)
 * - anti-spoiler step/reveal image gates
 */
export class GameSession {
  public readonly id: string;
  public readonly mode: GameMode;
  public readonly dateKey: DateKey | null;
  public readonly difficulty: Difficulty;
  public readonly generations: readonly Generation[];
  public readonly userId: string | null;
  public readonly guestToken: string | null;
  public readonly pokemonSlug: string;
  public readonly maskSeed: string;
  public readonly hardcoreTransform: HardcoreTransform;
  public readonly stagePlan: readonly StagePlanStep[];
  public readonly startedAt: string;

  private _currentStep: number;
  private _guesses: GuessRecord[];
  private _status: SessionStatus;
  private _score: number;
  private _finishedAt: string | null;

  private constructor(snapshot: GameSessionSnapshot) {
    this.id = snapshot.id;
    this.mode = snapshot.mode;
    this.dateKey = snapshot.dateKey;
    this.difficulty = snapshot.difficulty;
    this.generations = [...snapshot.generations];
    this.userId = snapshot.userId;
    this.guestToken = snapshot.guestToken;
    this.pokemonSlug = snapshot.pokemonSlug;
    this.maskSeed = snapshot.maskSeed;
    this.hardcoreTransform = snapshot.hardcoreTransform;
    this.stagePlan = snapshot.stagePlan.map((step) => ({
      ...step,
      unlockedLevels: [...step.unlockedLevels],
    }));
    this.startedAt = snapshot.startedAt;
    this._currentStep = snapshot.currentStep;
    this._guesses = snapshot.guesses.map((g) => ({ ...g }));
    this._status = snapshot.status;
    this._score = snapshot.score;
    this._finishedAt = snapshot.finishedAt;
  }

  static start(params: StartGameSessionParams): GameSession {
    const isDaily = params.mode === 'daily';
    const effectiveDifficulty: Difficulty = isDaily ? 'normal' : params.difficulty;
    const effectiveGenerations = isDaily
      ? [...ALL_GENERATIONS]
      : normalizeGenerations(params.generations);
    const effectiveTransform: HardcoreTransform = isDaily
      ? 'none'
      : (params.hardcoreTransform ?? 'none');
    const stagePlan = getStagePlan(effectiveDifficulty);
    const dateKey = isDaily ? (params.dateKey ?? null) : null;

    if (isDaily && !dateKey) {
      throw new DomainError('VALIDATION', 'MISSING_DATE_KEY', '每日挑战必须包含有效的日期键');
    }

    return new GameSession({
      id: params.id,
      mode: params.mode,
      dateKey,
      difficulty: effectiveDifficulty,
      generations: effectiveGenerations,
      userId: params.actor.userId,
      guestToken: params.actor.userId === null ? params.actor.guestToken : null,
      pokemonSlug: params.pokemonSlug,
      maskSeed: params.maskSeed,
      hardcoreTransform: effectiveTransform,
      stagePlan,
      currentStep: 1,
      guesses: [],
      status: 'playing',
      score: 0,
      startedAt: params.clock.now().toISOString(),
      finishedAt: null,
    });
  }

  static reconstitute(snapshot: GameSessionSnapshot): GameSession {
    return new GameSession(snapshot);
  }

  get currentStep(): number {
    return Math.min(Math.max(1, this._currentStep), this.stagePlan.length);
  }

  get maxSteps(): number {
    return this.stagePlan.length;
  }

  get guesses(): readonly GuessRecord[] {
    return this._guesses;
  }

  get status(): SessionStatus {
    return this._status;
  }

  get score(): number {
    return this._score;
  }

  get finishedAt(): string | null {
    return this._finishedAt;
  }

  isFinished(): boolean {
    return this._status !== 'playing';
  }

  getCurrentStepConfig(): StagePlanStep {
    return this.stagePlan[this.currentStep - 1]!;
  }

  getUnlockedLevels(): readonly StageLevel[] {
    return this.getCurrentStepConfig().unlockedLevels;
  }

  getRemainingTries(): number {
    if (this.isFinished()) {
      return 0;
    }
    return Math.max(0, this.maxSteps - this._guesses.length);
  }

  getCurrentPotentialScore(): number {
    if (this.isFinished()) {
      return 0;
    }
    return calculateScore(this.getCurrentStepConfig().baseScore, this.difficulty);
  }

  getImageUrl(): string {
    return this.isFinished()
      ? `/api/sessions/${this.id}/image?step=reveal`
      : `/api/sessions/${this.id}/image?step=${this.currentStep}`;
  }

  assertAccessibleBy(actor: SessionActor): void {
    if (this.userId !== null) {
      if (actor.userId !== this.userId) {
        throw new DomainError('FORBIDDEN', 'SESSION_FORBIDDEN', '无权访问该对局');
      }
      return;
    }

    if (
      this.guestToken !== null &&
      actor.guestToken !== null &&
      actor.guestToken !== this.guestToken
    ) {
      throw new DomainError('FORBIDDEN', 'SESSION_FORBIDDEN', '无权访问其他游客的对局');
    }
  }

  submitGuess(guessedPokemon: PokemonEntry, clock: ClockPort): GuessOutcome {
    if (this.isFinished()) {
      throw new DomainError('CONFLICT', 'SESSION_ALREADY_FINISHED', '该对局已经结束');
    }

    if (
      this._guesses.some(
        (g) => g.action === 'guess' && g.guessedSlug === guessedPokemon.slug,
      )
    ) {
      throw new DomainError('CONFLICT', 'DUPLICATE_GUESS', '你已经猜过这只宝可梦了');
    }

    const nowIso = clock.now().toISOString();
    const isCorrect = guessedPokemon.slug === this.pokemonSlug;

    const record: GuessRecord = {
      step: this.currentStep,
      action: 'guess',
      guessedSlug: guessedPokemon.slug,
      guessedNameZh: guessedPokemon.nameZhHans,
      guessedNameEn: guessedPokemon.nameEn,
      guessedDexNumber: guessedPokemon.dexNumber,
      isCorrect,
      at: nowIso,
    };

    this._guesses = [...this._guesses, record];

    if (isCorrect) {
      this._status = 'won';
      this._score = calculateSessionScore({
        difficulty: this.difficulty,
        step: this.currentStep,
        won: true,
      });
      this._finishedAt = nowIso;
    } else if (this.currentStep >= this.maxSteps) {
      this._status = 'lost';
      this._score = 0;
      this._finishedAt = nowIso;
    } else {
      this._currentStep = this.currentStep + 1;
    }

    return {
      isCorrect,
      finished: this.isFinished(),
      status: this._status,
      score: this._score,
    };
  }

  requestHint(clock: ClockPort): HintOutcome {
    if (this.isFinished()) {
      throw new DomainError('CONFLICT', 'SESSION_ALREADY_FINISHED', '该对局已经结束');
    }

    const nowIso = clock.now().toISOString();
    const record: GuessRecord = {
      step: this.currentStep,
      action: 'hint',
      isCorrect: false,
      at: nowIso,
    };

    this._guesses = [...this._guesses, record];

    if (this.currentStep >= this.maxSteps) {
      this._status = 'lost';
      this._score = 0;
      this._finishedAt = nowIso;
    } else {
      this._currentStep = this.currentStep + 1;
    }

    return {
      finished: this.isFinished(),
      status: this._status,
    };
  }

  /**
   * Anti-spoiler domain invariant:
   * - `step=reveal` is strictly forbidden while `status === 'playing'`.
   * - `step > currentStep` is strictly forbidden while `status === 'playing'`.
   */
  assertCanAccessImageStep(rawStep: string | undefined): ImageStepAccess {
    if (!rawStep || rawStep.trim().length === 0) {
      throw new DomainError('VALIDATION', 'MISSING_STEP', '缺少 step 参数');
    }

    const trimmedStep = rawStep.trim();

    if (trimmedStep === 'reveal') {
      if (!this.isFinished()) {
        throw new DomainError('FORBIDDEN', 'REVEAL_FORBIDDEN', '对局尚未结束，无法查看高清原图');
      }
      return { kind: 'reveal', maskMode: 'reveal' };
    }

    if (!/^\d+$/.test(trimmedStep)) {
      throw new DomainError('VALIDATION', 'INVALID_STEP', `无效的 step 参数: ${trimmedStep}`);
    }

    const requestedStep = Number.parseInt(trimmedStep, 10);
    if (requestedStep < 1 || requestedStep > this.maxSteps) {
      throw new DomainError(
        'VALIDATION',
        'INVALID_STEP',
        `step 超出当前难度范围 (1..${this.maxSteps})`,
      );
    }

    if (!this.isFinished() && requestedStep > this.currentStep) {
      throw new DomainError('FORBIDDEN', 'STEP_LOCKED', '该阶段尚未解锁，无法越级查看遮罩图');
    }

    const stepConfig = this.stagePlan[requestedStep - 1]!;
    return {
      kind: 'step',
      step: requestedStep,
      maskMode: stepConfig.maskMode,
    };
  }

  getMaskRequest(rawStep: string | undefined): SessionMaskRequest {
    const access = this.assertCanAccessImageStep(rawStep);
    return {
      pokemonSlug: this.pokemonSlug,
      maskMode: access.maskMode,
      maskSeed: this.maskSeed,
      transform: access.maskMode === 'reveal' ? 'none' : this.hardcoreTransform,
    };
  }

  toSnapshot(): GameSessionSnapshot {
    return {
      id: this.id,
      mode: this.mode,
      dateKey: this.dateKey,
      difficulty: this.difficulty,
      generations: [...this.generations],
      userId: this.userId,
      guestToken: this.guestToken,
      pokemonSlug: this.pokemonSlug,
      maskSeed: this.maskSeed,
      hardcoreTransform: this.hardcoreTransform,
      stagePlan: this.stagePlan.map((step) => ({
        ...step,
        unlockedLevels: [...step.unlockedLevels],
      })),
      currentStep: this.currentStep,
      guesses: this._guesses.map((g) => ({ ...g })),
      status: this._status,
      score: this._score,
      startedAt: this.startedAt,
      finishedAt: this._finishedAt,
    };
  }
}
