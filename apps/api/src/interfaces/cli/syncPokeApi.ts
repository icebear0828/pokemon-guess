import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GenerationSchema, type Generation } from '@pokemon/shared';
import {
  MAX_DEX_ID,
  resolveTargetDexIds,
} from '../../application/catalog/SyncPokeApiUseCase.js';
import { createContainer } from '../../composition/container.js';

export interface ParsedSyncArgs {
  readonly limit?: number;
  readonly generations?: readonly Generation[];
  readonly ids?: readonly number[];
  readonly all: boolean;
  readonly concurrency: number;
  readonly forceImages: boolean;
  readonly skipSeed: boolean;
  readonly seedPath?: string;
}

function parsePositiveIntList(raw: string, flagName: string, maxVal: number): number[] {
  const values: number[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (trimmed.length === 0) {
      continue;
    }
    if (!/^\d+$/.test(trimmed)) {
      throw new Error(`Invalid integer "${trimmed}" for ${flagName}`);
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (parsed < 1 || parsed > maxVal) {
      throw new Error(`Value ${parsed} out of range [1, ${maxVal}] for ${flagName}`);
    }
    values.push(parsed);
  }
  if (values.length === 0) {
    throw new Error(`${flagName} requires at least one numeric value`);
  }
  return values;
}

export function parseSyncArgs(argv: readonly string[]): ParsedSyncArgs {
  let limit: number | undefined;
  let generations: Generation[] | undefined;
  let ids: number[] | undefined;
  let all = false;
  let concurrency = 4;
  let forceImages = false;
  let skipSeed = false;
  let seedPath: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === undefined || arg === '--') {
      continue;
    }

    if (arg === '--all') {
      all = true;
      continue;
    }
    if (arg === '--force-images') {
      forceImages = true;
      continue;
    }
    if (arg === '--skip-seed') {
      skipSeed = true;
      continue;
    }

    const next = argv[i + 1];
    if (arg === '--limit') {
      if (!next || !/^\d+$/.test(next)) {
        throw new Error('--limit requires a positive integer');
      }
      const parsed = Number.parseInt(next, 10);
      if (parsed < 1 || parsed > MAX_DEX_ID) {
        throw new Error(`--limit must be between 1 and ${MAX_DEX_ID}`);
      }
      limit = parsed;
      i += 1;
      continue;
    }

    if (arg === '--gen') {
      if (!next) {
        throw new Error('--gen requires a comma-separated list of generations (1-9)');
      }
      generations = parsePositiveIntList(next, '--gen', 9).map((g) => GenerationSchema.parse(g));
      i += 1;
      continue;
    }

    if (arg === '--ids') {
      if (!next) {
        throw new Error('--ids requires a comma-separated list of dex numbers');
      }
      ids = parsePositiveIntList(next, '--ids', MAX_DEX_ID);
      i += 1;
      continue;
    }

    if (arg === '--concurrency') {
      if (!next || !/^\d+$/.test(next)) {
        throw new Error('--concurrency requires a positive integer');
      }
      const parsed = Number.parseInt(next, 10);
      if (parsed < 1 || parsed > 16) {
        throw new Error('--concurrency must be between 1 and 16');
      }
      concurrency = parsed;
      i += 1;
      continue;
    }

    if (arg === '--seed-path') {
      if (!next) {
        throw new Error('--seed-path requires a file path');
      }
      seedPath = next;
      i += 1;
      continue;
    }

    throw new Error(`Unknown CLI argument: ${arg}`);
  }

  return {
    limit,
    generations,
    ids,
    all,
    concurrency,
    forceImages,
    skipSeed,
    seedPath,
  };
}

async function runCli(): Promise<void> {
  const args = parseSyncArgs(process.argv.slice(2));
  const targetIds = resolveTargetDexIds(args);

  if (targetIds.length === 0) {
    console.error(
      'Usage: pnpm run sync:pokeapi -- [--limit N] [--gen 1,2] [--ids 25,150] [--all] [--concurrency 4] [--force-images] [--skip-seed]',
    );
    process.exitCode = 1;
    return;
  }

  const container = createContainer();
  try {
    const seedPath = args.seedPath
      ? path.resolve(process.cwd(), args.seedPath)
      : container.env.mediaSeedPath;

    console.log(
      `[sync:pokeapi] Syncing ${targetIds.length} Pokemon (concurrency=${args.concurrency}, db=${container.env.dbPath}, assets=${container.env.assetsDir})`,
    );

    const report = await container.useCases.catalog.syncPokeApi.execute({
      dexIds: targetIds,
      concurrency: args.concurrency,
      forceImages: args.forceImages,
      skipSeed: args.skipSeed,
      seedPath,
      onProgress: ({ completed, total, dexNumber, slug, nameZhHans }) => {
        if (completed % 10 === 0 || completed === total) {
          console.log(
            `[sync:pokeapi] Progress ${completed}/${total} (#${dexNumber} ${slug} / ${nameZhHans})`,
          );
        }
      },
    });

    console.log(
      `[sync:pokeapi] Completed: synced=${report.syncedCount}/${report.requestedCount}, imagesDownloaded=${report.imagesDownloaded}, imagesSkipped=${report.imagesSkipped}, failed=${report.failedIds.length}`,
    );

    if (report.seedResult) {
      console.log(
        `[sync:pokeapi] Media seed: matched=${report.seedResult.matchedInBase}/${report.seedResult.totalInSeed}, inserted=${report.seedResult.inserted}, updated=${report.seedResult.updated}, skippedAdmin=${report.seedResult.skippedAdminOverrides}`,
      );
    }

    if (report.failedIds.length > 0) {
      for (const fail of report.failedIds) {
        console.error(`[sync:pokeapi] FAILED #${fail.id}: ${fail.error}`);
      }
      process.exitCode = 1;
    }
  } finally {
    container.close();
  }
}

const isEntryPoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntryPoint) {
  runCli().catch((error: unknown) => {
    console.error('[sync:pokeapi] Fatal error:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
