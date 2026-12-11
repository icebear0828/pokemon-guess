import type { Generation } from '@pokemon/shared';
import type {
  AssetStoragePort,
  MediaSeedLoadResult,
  MediaSeedSourcePort,
  PokeApiSourcePort,
  PokemonCatalogRepository,
} from '../../domain/catalog/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';

export const MAX_DEX_ID = 1025;

export const GENERATION_DEX_RANGES: Readonly<Record<Generation, readonly [number, number]>> = {
  1: [1, 151],
  2: [152, 251],
  3: [252, 386],
  4: [387, 493],
  5: [494, 649],
  6: [650, 721],
  7: [722, 809],
  8: [810, 905],
  9: [906, 1025],
} as const;

export interface SyncSelection {
  readonly limit?: number;
  readonly generations?: readonly Generation[];
  readonly ids?: readonly number[];
  readonly all?: boolean;
}

export function resolveTargetDexIds(selection: SyncSelection): number[] {
  const idSet = new Set<number>();

  if (selection.all) {
    for (let id = 1; id <= MAX_DEX_ID; id += 1) {
      idSet.add(id);
    }
  } else {
    if (selection.limit !== undefined) {
      const upper = Math.min(MAX_DEX_ID, Math.max(0, selection.limit));
      for (let id = 1; id <= upper; id += 1) {
        idSet.add(id);
      }
    }
    if (selection.generations !== undefined) {
      for (const gen of selection.generations) {
        const [start, end] = GENERATION_DEX_RANGES[gen];
        for (let id = start; id <= end; id += 1) {
          idSet.add(id);
        }
      }
    }
    if (selection.ids !== undefined) {
      for (const id of selection.ids) {
        if (id >= 1 && id <= MAX_DEX_ID) {
          idSet.add(id);
        }
      }
    }
  }

  return [...idSet].sort((a, b) => a - b);
}

export interface SyncProgressEvent {
  readonly completed: number;
  readonly total: number;
  readonly dexNumber: number;
  readonly slug: string;
  readonly nameZhHans: string;
}

export interface SyncPokeApiInput {
  readonly dexIds: readonly number[];
  readonly concurrency?: number;
  readonly forceImages?: boolean;
  readonly skipSeed?: boolean;
  readonly seedPath?: string;
  readonly onProgress?: (event: SyncProgressEvent) => void;
}

export interface SyncFailureRecord {
  readonly id: number;
  readonly error: string;
}

export interface SyncPokeApiOutput {
  readonly requestedCount: number;
  readonly syncedCount: number;
  readonly failedIds: readonly SyncFailureRecord[];
  readonly imagesDownloaded: number;
  readonly imagesSkipped: number;
  readonly seedResult: MediaSeedLoadResult | null;
}

export interface SyncPokeApiUseCaseDeps {
  readonly catalog: PokemonCatalogRepository;
  readonly assets: AssetStoragePort;
  readonly pokeApiSource: PokeApiSourcePort;
  readonly mediaSeedSource?: MediaSeedSourcePort;
}

export class SyncPokeApiUseCase {
  constructor(private readonly deps: SyncPokeApiUseCaseDeps) {}

  async execute(input: SyncPokeApiInput): Promise<SyncPokeApiOutput> {
    const dexIds = [...input.dexIds];
    const concurrency = Math.max(1, Math.min(16, input.concurrency ?? 4));
    const forceImages = input.forceImages ?? false;

    let cursor = 0;
    let completed = 0;
    let syncedCount = 0;
    let imagesDownloaded = 0;
    let imagesSkipped = 0;
    const failedIds: SyncFailureRecord[] = [];

    const syncSingle = async (dexId: number): Promise<void> => {
      const { record, artworkUrl } = await this.deps.pokeApiSource.fetchPokemonByDexId(dexId);

      const artworkAlreadyPresent =
        !forceImages && (await this.deps.assets.exists(record.baseAssetKey));

      if (artworkAlreadyPresent) {
        imagesSkipped += 1;
      } else {
        if (!artworkUrl) {
          throw new DomainError(
            'NOT_FOUND',
            'ARTWORK_URL_MISSING',
            `No official artwork or sprite URL available for ${record.slug} (#${record.dexNumber})`,
          );
        }
        const downloaded = await this.deps.pokeApiSource.downloadArtwork(artworkUrl);
        await this.deps.assets.put(
          record.baseAssetKey,
          downloaded.buffer,
          downloaded.contentType,
        );
        imagesDownloaded += 1;
      }

      await this.deps.catalog.upsertBase(record);
      syncedCount += 1;
      completed += 1;

      input.onProgress?.({
        completed,
        total: dexIds.length,
        dexNumber: record.dexNumber,
        slug: record.slug,
        nameZhHans: record.nameZhHans,
      });
    };

    const worker = async (): Promise<void> => {
      while (cursor < dexIds.length) {
        const index = cursor;
        cursor += 1;
        const dexId = dexIds[index];
        if (dexId === undefined) {
          break;
        }
        try {
          await syncSingle(dexId);
        } catch (error) {
          completed += 1;
          failedIds.push({
            id: dexId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    };

    const workerCount = Math.min(concurrency, Math.max(1, dexIds.length));
    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    let seedResult: MediaSeedLoadResult | null = null;
    if (!input.skipSeed && this.deps.mediaSeedSource) {
      const entries = await this.deps.mediaSeedSource.loadEntries(input.seedPath);
      seedResult = await this.deps.catalog.applyMediaSeedEntries(entries);
    }

    return {
      requestedCount: dexIds.length,
      syncedCount,
      failedIds,
      imagesDownloaded,
      imagesSkipped,
      seedResult,
    };
  }
}
