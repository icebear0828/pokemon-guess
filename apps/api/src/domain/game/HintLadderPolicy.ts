import type {
  ClueLv2,
  ClueLv3,
  ClueLv4,
  ClueLv5,
  ClueLv6,
  MediaAppearance,
  MergedPokemon,
  RevealedStat,
  SessionAnswer,
  SessionClues,
  StageLevel,
  StatKey,
} from '@pokemon/shared';
import {
  GENERATION_REGIONS,
  POKEMON_TYPE_LABELS_ZH,
  STAT_KEYS,
  STAT_LABELS_ZH,
} from '@pokemon/shared';
import {
  REDACTION_MASK,
  normalizeFlavorText,
  redactPokemonLore,
} from '../catalog/LoreRedactor.js';
import { PokemonEntry } from '../catalog/PokemonEntry.js';
import type { HmacSignerPort } from '../shared/ports.js';

type PokemonInput = PokemonEntry | MergedPokemon;

function toMerged(input: PokemonInput): MergedPokemon {
  return input instanceof PokemonEntry ? input.toMergedRecord() : input;
}

function pickDeterministicOrder<T>(
  items: readonly T[],
  seed: string,
  signer: HmacSignerPort,
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = signer.sha256Uint32(`${seed}:${i}`) % (i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

function toRevealedStat(pokemon: MergedPokemon, key: StatKey): RevealedStat {
  return {
    key,
    labelZh: STAT_LABELS_ZH[key],
    value: pokemon.stats[key],
  };
}

function selectRawFlavorText(
  candidates: readonly string[],
  seed: string,
  signer: HmacSignerPort,
  customOverride?: string | null,
): string | null {
  if (customOverride && customOverride.trim().length > 0) {
    return normalizeFlavorText(customOverride);
  }
  const cleaned = candidates
    .map((entry) => normalizeFlavorText(entry))
    .filter((entry) => entry.length > 0);
  if (cleaned.length === 0) {
    return null;
  }
  const informative = cleaned.filter((entry) => entry.length >= 12);
  const pool = informative.length > 0 ? informative : cleaned;
  const index = signer.sha256Uint32(`${seed}:0`) % pool.length;
  return pool[index] ?? pool[0] ?? null;
}

function countZhChars(nameZh: string): number {
  return Math.max(1, Array.from(nameZh.trim()).length);
}

function countEnLetters(nameEn: string): number {
  const letters = nameEn.replace(/[^A-Za-z]/g, '');
  if (letters.length > 0) {
    return letters.length;
  }
  return Math.max(1, Array.from(nameEn.trim()).length);
}

function extractEnInitial(nameEn: string): string {
  const match = /[A-Za-z]/.exec(nameEn);
  if (match && match[0]) {
    return match[0].toUpperCase();
  }
  const firstChar = Array.from(nameEn.trim())[0];
  return firstChar ? firstChar.toUpperCase() : '?';
}

function redactMediaAppearance(
  item: MediaAppearance,
  pokemon: MergedPokemon,
): MediaAppearance {
  const redactedTitle = redactPokemonLore(item.title, pokemon) || REDACTION_MASK;
  const result: MediaAppearance = {
    type: item.type,
    title: redactedTitle,
  };
  if (item.year !== undefined) {
    result.year = item.year;
  }
  if (item.roleNote !== undefined) {
    const redactedNote = redactPokemonLore(item.roleNote, pokemon);
    if (redactedNote.length > 0) {
      result.roleNote = redactedNote;
    }
  }
  return result;
}

interface ClueBuildContext {
  readonly pokemon: MergedPokemon;
  readonly maskSeed: string;
  readonly statOrder: readonly StatKey[];
  readonly signer: HmacSignerPort;
}

interface StagePipelineEntry {
  readonly level: StageLevel;
  readonly apply: (clues: SessionClues, ctx: ClueBuildContext) => void;
}

function buildClueLv2(pokemon: MergedPokemon): ClueLv2 {
  const regionFallback = GENERATION_REGIONS[pokemon.generation];
  return {
    zhCharCount: countZhChars(pokemon.nameZhHans),
    enCharCount: countEnLetters(pokemon.nameEn),
    generation: pokemon.generation,
    regionZh: pokemon.regionZh.trim() || regionFallback.regionZh,
    regionEn: pokemon.regionEn.trim() || regionFallback.regionEn,
  };
}

function buildClueLv3(ctx: ClueBuildContext): ClueLv3 {
  const firstTwo = ctx.statOrder.slice(0, 2);
  return {
    bst: ctx.pokemon.stats.bst,
    stats: firstTwo.map((key) => toRevealedStat(ctx.pokemon, key)),
  };
}

function buildClueLv4(pokemon: MergedPokemon): ClueLv4 {
  return {
    types: [...pokemon.types],
    typesZh: pokemon.types.map((t) => POKEMON_TYPE_LABELS_ZH[t]),
    genusZh: pokemon.genusZh.trim() || '未知分类',
    genusEn: pokemon.genusEn.trim() || 'Unknown',
  };
}

function buildClueLv5(ctx: ClueBuildContext): ClueLv5 {
  const rawZh = selectRawFlavorText(
    ctx.pokemon.flavorTextsZh,
    `${ctx.maskSeed}:${ctx.pokemon.slug}:lore:zh`,
    ctx.signer,
    ctx.pokemon.customLoreZh,
  );
  const rawEn = selectRawFlavorText(
    ctx.pokemon.flavorTextsEn,
    `${ctx.maskSeed}:${ctx.pokemon.slug}:lore:en`,
    ctx.signer,
  );

  const nextTwo = ctx.statOrder.slice(2, 4);

  return {
    flavorTextZh: rawZh ? redactPokemonLore(rawZh, ctx.pokemon) : null,
    flavorTextEn: rawEn ? redactPokemonLore(rawEn, ctx.pokemon) : null,
    extraStats: nextTwo.map((key) => toRevealedStat(ctx.pokemon, key)),
  };
}

function buildClueLv6(pokemon: MergedPokemon): ClueLv6 {
  const hasMedia = pokemon.mediaAppearances.length > 0;
  const rawEvolution = pokemon.evolutionHintZh.trim() || '暂无进化线索';
  const redactedEvolution = redactPokemonLore(rawEvolution, pokemon) || '暂无进化线索';

  const clue: ClueLv6 = {
    hasMediaAppearances: hasMedia,
    mediaAppearances: hasMedia
      ? pokemon.mediaAppearances.map((item) => redactMediaAppearance(item, pokemon))
      : [],
    fallback: hasMedia
      ? null
      : {
          debutGames: pokemon.debutGames.map((g) => g.trim()).filter((g) => g.length > 0),
          abilities: pokemon.abilities.map((a) => a.trim()).filter((a) => a.length > 0),
          evolutionHintZh: redactedEvolution,
        },
    enInitial: extractEnInitial(pokemon.nameEn),
    evolutionHintZh: redactedEvolution,
  };

  const redactedExtraHints = pokemon.customExtraHints
    .map((hint) => redactPokemonLore(hint, pokemon))
    .filter((hint) => hint.length > 0);
  if (redactedExtraHints.length > 0) {
    clue.extraHints = redactedExtraHints;
  }

  return clue;
}

/**
 * Declarative 6-stage clue ladder policy.
 * Locked stages remain completely omitted from serialized clues objects.
 */
export const STAGE_CLUE_PIPELINE: readonly StagePipelineEntry[] = [
  {
    level: 2,
    apply: (clues, ctx) => {
      clues.lv2 = buildClueLv2(ctx.pokemon);
    },
  },
  {
    level: 3,
    apply: (clues, ctx) => {
      clues.lv3 = buildClueLv3(ctx);
    },
  },
  {
    level: 4,
    apply: (clues, ctx) => {
      clues.lv4 = buildClueLv4(ctx.pokemon);
    },
  },
  {
    level: 5,
    apply: (clues, ctx) => {
      clues.lv5 = buildClueLv5(ctx);
    },
  },
  {
    level: 6,
    apply: (clues, ctx) => {
      clues.lv6 = buildClueLv6(ctx.pokemon);
    },
  },
] as const;

export function buildSessionClues(
  input: PokemonInput,
  unlockedLevels: readonly StageLevel[],
  maskSeed: string,
  signer: HmacSignerPort,
): SessionClues {
  const pokemon = toMerged(input);
  const unlockedSet = new Set<StageLevel>(unlockedLevels);
  const statOrder = pickDeterministicOrder(
    STAT_KEYS,
    `${maskSeed}:${pokemon.slug}:stats`,
    signer,
  );
  const ctx: ClueBuildContext = {
    pokemon,
    maskSeed,
    statOrder,
    signer,
  };

  const clues: SessionClues = {};
  for (const stage of STAGE_CLUE_PIPELINE) {
    if (unlockedSet.has(stage.level)) {
      stage.apply(clues, ctx);
    }
  }
  return clues;
}

export function buildSessionAnswer(
  input: PokemonInput,
  sessionId: string,
  maskSeed: string,
  signer: HmacSignerPort,
): SessionAnswer {
  const pokemon = toMerged(input);
  const regionFallback = GENERATION_REGIONS[pokemon.generation];
  const rawFlavorZh = selectRawFlavorText(
    pokemon.flavorTextsZh,
    `${maskSeed}:${pokemon.slug}:lore:zh`,
    signer,
    pokemon.customLoreZh,
  );
  const rawFlavorEn = selectRawFlavorText(
    pokemon.flavorTextsEn,
    `${maskSeed}:${pokemon.slug}:lore:en`,
    signer,
  );

  return {
    slug: pokemon.slug,
    dexNumber: pokemon.dexNumber,
    generation: pokemon.generation,
    regionZh: pokemon.regionZh.trim() || regionFallback.regionZh,
    regionEn: pokemon.regionEn.trim() || regionFallback.regionEn,
    nameZhHans: pokemon.nameZhHans,
    nameZhHant: pokemon.nameZhHant,
    nameEn: pokemon.nameEn,
    genusZh: pokemon.genusZh,
    genusEn: pokemon.genusEn,
    types: [...pokemon.types],
    typesZh: pokemon.types.map((t) => POKEMON_TYPE_LABELS_ZH[t]),
    stats: { ...pokemon.stats },
    abilities: [...pokemon.abilities],
    debutGames: [...pokemon.debutGames],
    evolutionHintZh: pokemon.evolutionHintZh,
    flavorTextZh: rawFlavorZh,
    flavorTextEn: rawFlavorEn,
    mediaAppearances: pokemon.mediaAppearances.map((m) => ({ ...m })),
    revealImageUrl: `/api/sessions/${sessionId}/image?step=reveal`,
  };
}

export const HintLadderPolicy = {
  pipeline: STAGE_CLUE_PIPELINE,
  buildClues: buildSessionClues,
  buildAnswer: buildSessionAnswer,
} as const;
