import { z } from 'zod';
import {
  GENERATION_REGIONS,
  PokemonBaseRecordSchema,
  PokemonSlugSchema,
  PokemonTypeSchema,
  type BaseStats,
  type Generation,
  type PokemonBaseRecord,
  type PokemonType,
} from '@pokemon/shared';
import { GENERATION_DEX_RANGES } from '../../application/catalog/SyncPokeApiUseCase.js';
import type {
  PokeApiDownloadedArtwork,
  PokeApiFetchedPokemon,
  PokeApiSourcePort,
} from '../../domain/catalog/ports.js';
import { detectImageContentType } from '../storage/assetUtils.js';
import { computePinyin } from './pinyin.js';

const POKEAPI_BASE_URL = 'https://pokeapi.co/api/v2';

const GENERATION_NAME_TO_NUMBER: Readonly<Record<string, Generation>> = {
  'generation-i': 1,
  'generation-ii': 2,
  'generation-iii': 3,
  'generation-iv': 4,
  'generation-v': 5,
  'generation-vi': 6,
  'generation-vii': 7,
  'generation-viii': 8,
  'generation-ix': 9,
};

const GENERATION_DEBUT_GAMES_ZH: Readonly<Record<Generation, readonly string[]>> = {
  1: ['红', '绿'],
  2: ['金', '银'],
  3: ['红宝石', '蓝宝石'],
  4: ['钻石', '珍珠'],
  5: ['黑', '白'],
  6: ['X', 'Y'],
  7: ['太阳', '月亮'],
  8: ['剑', '盾'],
  9: ['朱', '紫'],
};

const PokeApiNamedRefSchema = z.object({
  name: z.string().min(1),
  url: z.string().url().optional(),
});

const PokeApiSpeciesSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  is_legendary: z.boolean().default(false),
  is_mythical: z.boolean().default(false),
  generation: PokeApiNamedRefSchema.nullable().optional(),
  evolution_chain: z.object({ url: z.string().url() }).nullable().optional(),
  varieties: z
    .array(
      z.object({
        is_default: z.boolean(),
        pokemon: z.object({ name: z.string().min(1), url: z.string().url() }),
      }),
    )
    .default([]),
  names: z
    .array(
      z.object({
        language: PokeApiNamedRefSchema,
        name: z.string(),
      }),
    )
    .default([]),
  genera: z
    .array(
      z.object({
        language: PokeApiNamedRefSchema,
        genus: z.string(),
      }),
    )
    .default([]),
  flavor_text_entries: z
    .array(
      z.object({
        language: PokeApiNamedRefSchema,
        flavor_text: z.string(),
        version: PokeApiNamedRefSchema.optional(),
      }),
    )
    .default([]),
});

const PokeApiPokemonSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  types: z.array(
    z.object({
      slot: z.number().int().positive(),
      type: PokeApiNamedRefSchema,
    }),
  ),
  stats: z.array(
    z.object({
      base_stat: z.number().int().min(1),
      stat: PokeApiNamedRefSchema,
    }),
  ),
  abilities: z
    .array(
      z.object({
        ability: z.object({ name: z.string().min(1), url: z.string().url().optional() }),
        is_hidden: z.boolean().optional(),
      }),
    )
    .default([]),
  sprites: z.object({
    front_default: z.string().url().nullable().optional(),
    other: z
      .object({
        'official-artwork': z
          .object({
            front_default: z.string().url().nullable().optional(),
          })
          .optional(),
      })
      .optional(),
  }),
});

export interface PokeApiEvolutionChainNode {
  readonly species: { readonly name: string };
  readonly evolves_to: readonly PokeApiEvolutionChainNode[];
}

const PokeApiEvolutionChainNodeSchema: z.ZodType<PokeApiEvolutionChainNode> = z.lazy(() =>
  z.object({
    species: z.object({ name: z.string().min(1) }),
    evolves_to: z.array(PokeApiEvolutionChainNodeSchema),
  }),
);

const PokeApiEvolutionChainSchema = z.object({
  id: z.number().int().positive(),
  chain: PokeApiEvolutionChainNodeSchema,
});

const PokeApiAbilitySchema = z.object({
  name: z.string().min(1),
  names: z
    .array(
      z.object({
        language: PokeApiNamedRefSchema,
        name: z.string(),
      }),
    )
    .default([]),
});

function generationFromDexNumber(dexNumber: number): Generation {
  const gens: readonly Generation[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (const gen of gens) {
    const [start, end] = GENERATION_DEX_RANGES[gen];
    if (dexNumber >= start && dexNumber <= end) {
      return gen;
    }
  }
  return 9;
}

function resolveDebutGamesZh(dexNumber: number, generation: Generation): string[] {
  if (dexNumber === 808 || dexNumber === 809) {
    return ["Let's Go! 皮卡丘", "Let's Go! 伊布"];
  }
  if (dexNumber >= 899 && dexNumber <= 905) {
    return ['宝可梦传说 阿尔宙斯'];
  }
  if (dexNumber >= 1011 && dexNumber <= 1025) {
    return ['朱·紫 零之秘宝'];
  }
  return [...GENERATION_DEBUT_GAMES_ZH[generation]];
}

interface EvolutionNodePosition {
  readonly depth: number;
  readonly childrenCount: number;
  readonly siblingCount: number;
}

function getTreeMaxDepth(node: PokeApiEvolutionChainNode, currentDepth = 0): number {
  if (node.evolves_to.length === 0) {
    return currentDepth;
  }
  let maxDepth = currentDepth;
  for (const child of node.evolves_to) {
    const childDepth = getTreeMaxDepth(child, currentDepth + 1);
    if (childDepth > maxDepth) {
      maxDepth = childDepth;
    }
  }
  return maxDepth;
}

function findNodeInChain(
  node: PokeApiEvolutionChainNode,
  targetSlug: string,
  depth = 0,
  siblingCount = 1,
): EvolutionNodePosition | null {
  if (node.species.name === targetSlug) {
    return {
      depth,
      childrenCount: node.evolves_to.length,
      siblingCount,
    };
  }
  for (const child of node.evolves_to) {
    const found = findNodeInChain(child, targetSlug, depth + 1, node.evolves_to.length);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

/**
 * Produces an informative, spoiler-free Chinese evolution hint without naming
 * any species in the evolution chain.
 */
export function buildEvolutionHintZh(
  chainRoot: PokeApiEvolutionChainNode | null,
  speciesSlug: string,
  isLegendary: boolean,
  isMythical: boolean,
): string {
  if (chainRoot === null) {
    if (isMythical) return '幻之宝可梦，无进化形态';
    if (isLegendary) return '传说宝可梦，无进化形态';
    return '进化链信息暂缺';
  }

  const maxDepth = getTreeMaxDepth(chainRoot);
  const totalStages = maxDepth + 1;

  if (totalStages === 1) {
    if (isMythical) return '幻之宝可梦，无进化形态';
    if (isLegendary) return '传说宝可梦，无进化形态';
    return '独立形态，无进化链';
  }

  const pos = findNodeInChain(chainRoot, speciesSlug);
  if (pos === null) {
    return `隶属 ${totalStages} 阶进化链`;
  }

  const stageNum = pos.depth + 1;
  const stageRole =
    stageNum === 1
      ? '初始形态'
      : pos.childrenCount === 0
        ? '最终进化形态'
        : '中间进化形态';

  if (pos.childrenCount > 1) {
    return `共 ${totalStages} 阶进化链，当前处于第 ${stageNum} 阶段（${stageRole}，拥有 ${pos.childrenCount} 条分支进化路线）`;
  }
  if (pos.siblingCount > 1) {
    return `共 ${totalStages} 阶分支进化链，当前处于第 ${stageNum} 阶段（${stageRole}）`;
  }
  return `共 ${totalStages} 阶进化链，当前处于第 ${stageNum} 阶段（${stageRole}）`;
}

function cleanFlavorText(raw: string, isChinese: boolean): string {
  if (isChinese) {
    return raw.replace(/[\r\n\f\u00ad]+/g, '').replace(/\s{2,}/g, ' ').trim();
  }
  return raw.replace(/[\r\n\f]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

function extractFlavorTexts(
  entries: ReadonlyArray<{ readonly language: { readonly name: string }; readonly flavor_text: string }>,
  preferredLanguages: readonly string[],
  isChinese: boolean,
  maxItems = 5,
): string[] {
  const seen = new Set<string>();
  const results: string[] = [];

  for (const lang of preferredLanguages) {
    const targetLang = lang.toLowerCase();
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const entry = entries[i];
      if (!entry || entry.language.name.toLowerCase() !== targetLang) {
        continue;
      }
      const cleaned = cleanFlavorText(entry.flavor_text, isChinese);
      if (cleaned.length > 0 && !seen.has(cleaned)) {
        seen.add(cleaned);
        results.push(cleaned);
        if (results.length >= maxItems) {
          return results;
        }
      }
    }
    if (results.length > 0) {
      break;
    }
  }

  return results;
}

function findLocalizedValue<T extends { readonly language: { readonly name: string } }>(
  entries: readonly T[],
  lang: string,
): T | undefined {
  const target = lang.toLowerCase();
  return entries.find((entry) => entry.language.name.toLowerCase() === target);
}

function titleCaseSlug(slug: string): string {
  return slug
    .split('-')
    .map((part) => (part.length > 0 ? `${part[0]!.toUpperCase()}${part.slice(1)}` : ''))
    .join(' ');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  url: string,
  fetchImpl: typeof fetch,
  maxRetries = 3,
  timeoutMs = 15_000,
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        headers: {
          'user-agent': 'pokemon-guess-sync/1.0',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) {
        return response;
      }
      if (response.status === 429 || response.status >= 500) {
        lastError = new Error(`HTTP ${response.status} for ${url}`);
      } else {
        throw new Error(`HTTP ${response.status} for ${url}`);
      }
    } catch (error) {
      lastError = error;
    }

    if (attempt < maxRetries) {
      await sleep(300 * attempt * attempt);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Failed to fetch ${url}: ${String(lastError)}`);
}

async function fetchJsonValidated<T>(
  url: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  fetchImpl: typeof fetch,
): Promise<T> {
  const response = await fetchWithRetry(url, fetchImpl);
  const raw: unknown = await response.json();
  return schema.parse(raw);
}

/**
 * Builds candidate URLs for downloading a PokéAPI sprite/artwork file.
 * If the primary `raw.githubusercontent.com/{owner}/{repo}/{branch}/{path}` host
 * fails due to regional TLS resets, falls back to the identical file via jsDelivr.
 */
export function buildArtworkCandidateUrls(primaryUrl: string): string[] {
  const candidates = [primaryUrl];
  const rawMatch = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/.exec(
    primaryUrl,
  );
  if (rawMatch) {
    const [, owner, repo, branch, filePath] = rawMatch;
    if (owner && repo && branch && filePath) {
      candidates.push(`https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`);
    }
  }
  return candidates;
}

export interface PokeApiHttpAdapterOptions {
  readonly fetchImpl?: typeof fetch;
}

export class PokeApiHttpAdapter implements PokeApiSourcePort {
  private readonly fetchImpl: typeof fetch;
  private readonly evolutionCache = new Map<string, Promise<PokeApiEvolutionChainNode | null>>();
  private readonly abilityCache = new Map<string, Promise<string>>();
  private preferMirrorForArtwork = false;

  constructor(options: PokeApiHttpAdapterOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  private getEvolutionChain(url: string): Promise<PokeApiEvolutionChainNode | null> {
    const cached = this.evolutionCache.get(url);
    if (cached !== undefined) {
      return cached;
    }
    const promise = fetchJsonValidated(url, PokeApiEvolutionChainSchema, this.fetchImpl)
      .then((parsed) => parsed.chain)
      .catch(() => null);
    this.evolutionCache.set(url, promise);
    return promise;
  }

  private getAbilityLabelZh(abilityName: string, abilityUrl?: string): Promise<string> {
    const cached = this.abilityCache.get(abilityName);
    if (cached !== undefined) {
      return cached;
    }
    const targetUrl = abilityUrl ?? `${POKEAPI_BASE_URL}/ability/${abilityName}`;
    const promise = fetchJsonValidated(targetUrl, PokeApiAbilitySchema, this.fetchImpl)
      .then((parsed) => {
        const zhHans = findLocalizedValue(parsed.names, 'zh-hans')?.name;
        const zhHant = findLocalizedValue(parsed.names, 'zh-hant')?.name;
        const en = findLocalizedValue(parsed.names, 'en')?.name;
        return zhHans ?? zhHant ?? en ?? titleCaseSlug(abilityName);
      })
      .catch(() => titleCaseSlug(abilityName));
    this.abilityCache.set(abilityName, promise);
    return promise;
  }

  async fetchPokemonByDexId(dexId: number): Promise<PokeApiFetchedPokemon> {
    const species = await fetchJsonValidated(
      `${POKEAPI_BASE_URL}/pokemon-species/${dexId}`,
      PokeApiSpeciesSchema,
      this.fetchImpl,
    );

    const defaultVariety = species.varieties.find((v) => v.is_default) ?? species.varieties[0];
    const pokemonUrl = defaultVariety?.pokemon.url ?? `${POKEAPI_BASE_URL}/pokemon/${dexId}`;

    const [pokemon, evolutionChain] = await Promise.all([
      fetchJsonValidated(pokemonUrl, PokeApiPokemonSchema, this.fetchImpl),
      species.evolution_chain?.url
        ? this.getEvolutionChain(species.evolution_chain.url)
        : Promise.resolve(null),
    ]);

    const slug = PokemonSlugSchema.parse(species.name.toLowerCase());
    const generation: Generation =
      (species.generation?.name
        ? GENERATION_NAME_TO_NUMBER[species.generation.name]
        : undefined) ?? generationFromDexNumber(species.id);
    const regionInfo = GENERATION_REGIONS[generation];

    const nameEn =
      findLocalizedValue(species.names, 'en')?.name.trim() || titleCaseSlug(slug);
    const nameZhHans =
      findLocalizedValue(species.names, 'zh-hans')?.name.trim() ||
      findLocalizedValue(species.names, 'zh-hant')?.name.trim() ||
      nameEn;
    const nameZhHant =
      findLocalizedValue(species.names, 'zh-hant')?.name.trim() || nameZhHans;

    const { pinyin, pinyinInitials } = computePinyin(nameZhHans);

    const aliasSet = new Set<string>();
    if (nameZhHant !== nameZhHans) {
      aliasSet.add(nameZhHant);
    }
    if (slug !== nameEn.toLowerCase()) {
      aliasSet.add(slug);
    }
    const jaName = findLocalizedValue(species.names, 'ja')?.name.trim();
    if (jaName && jaName.length > 0 && jaName !== nameZhHans && jaName !== nameZhHant) {
      aliasSet.add(jaName);
    }

    const genusZh =
      findLocalizedValue(species.genera, 'zh-hans')?.genus.trim() ||
      findLocalizedValue(species.genera, 'zh-hant')?.genus.trim() ||
      '宝可梦';
    const genusEn = findLocalizedValue(species.genera, 'en')?.genus.trim() || 'Pokémon';

    const types: PokemonType[] = [...pokemon.types]
      .sort((a, b) => a.slot - b.slot)
      .map((entry) => PokemonTypeSchema.parse(entry.type.name));

    const statMap = new Map<string, number>();
    for (const statEntry of pokemon.stats) {
      statMap.set(statEntry.stat.name, statEntry.base_stat);
    }
    const hp = statMap.get('hp') ?? 1;
    const atk = statMap.get('attack') ?? 1;
    const def = statMap.get('defense') ?? 1;
    const spa = statMap.get('special-attack') ?? 1;
    const spd = statMap.get('special-defense') ?? 1;
    const spe = statMap.get('speed') ?? 1;
    const stats: BaseStats = {
      hp,
      atk,
      def,
      spa,
      spd,
      spe,
      bst: hp + atk + def + spa + spd + spe,
    };

    const abilityNamesRaw = await Promise.all(
      pokemon.abilities.map((entry) =>
        this.getAbilityLabelZh(entry.ability.name, entry.ability.url),
      ),
    );
    const abilities = [...new Set(abilityNamesRaw.filter((a) => a.length > 0))];
    const debutGames = resolveDebutGamesZh(species.id, generation);
    const evolutionHintZh = buildEvolutionHintZh(
      evolutionChain,
      species.name,
      species.is_legendary,
      species.is_mythical,
    );

    const flavorTextsZh = extractFlavorTexts(
      species.flavor_text_entries,
      ['zh-Hans', 'zh-Hant'],
      true,
    );
    const flavorTextsEn = extractFlavorTexts(species.flavor_text_entries, ['en'], false);

    const baseAssetKey = `base/${slug}.png`;
    const artworkUrl =
      pokemon.sprites.other?.['official-artwork']?.front_default ??
      pokemon.sprites.front_default ??
      null;

    const record: PokemonBaseRecord = PokemonBaseRecordSchema.parse({
      slug,
      dexNumber: species.id,
      formKey: 'default',
      isDefaultForm: true,
      generation,
      regionZh: regionInfo.regionZh,
      regionEn: regionInfo.regionEn,
      nameZhHans,
      nameZhHant,
      nameEn,
      pinyin,
      pinyinInitials,
      aliases: [...aliasSet],
      genusZh,
      genusEn,
      types,
      stats,
      abilities,
      debutGames,
      evolutionHintZh,
      flavorTextsZh,
      flavorTextsEn,
      baseAssetKey,
      syncedAt: new Date().toISOString(),
    });

    return { record, artworkUrl };
  }

  async downloadArtwork(artworkUrl: string): Promise<PokeApiDownloadedArtwork> {
    const candidates = buildArtworkCandidateUrls(artworkUrl);
    const orderedCandidates =
      this.preferMirrorForArtwork && candidates.length > 1
        ? [...candidates.slice(1), candidates[0]!]
        : candidates;

    let imgBuffer: Buffer | null = null;
    let lastImgError: unknown;
    for (const candidateUrl of orderedCandidates) {
      try {
        const isPrimaryRaw =
          candidateUrl === artworkUrl && candidateUrl.includes('raw.githubusercontent.com');
        const imgResponse = await fetchWithRetry(
          candidateUrl,
          this.fetchImpl,
          isPrimaryRaw && candidates.length > 1 ? 1 : 3,
        );
        imgBuffer = Buffer.from(await imgResponse.arrayBuffer());
        break;
      } catch (error) {
        lastImgError = error;
        if (candidateUrl === artworkUrl && candidates.length > 1) {
          this.preferMirrorForArtwork = true;
        }
      }
    }

    if (imgBuffer === null) {
      throw lastImgError instanceof Error
        ? lastImgError
        : new Error(`Failed to download artwork (${artworkUrl}): ${String(lastImgError)}`);
    }

    const contentType = detectImageContentType(imgBuffer);
    if (contentType === null) {
      throw new Error(`Downloaded artwork from ${artworkUrl} is not a valid PNG/WebP image`);
    }

    return {
      buffer: imgBuffer,
      contentType,
    };
  }
}
