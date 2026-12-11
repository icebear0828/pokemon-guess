import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContainer } from '../../composition/container.js';

export interface ParsedImportPackArgs {
  readonly packDir: string;
  readonly dryRun: boolean;
  readonly updatedBy: string;
}

export function parseImportPackArgs(argv: readonly string[]): ParsedImportPackArgs {
  let packDir: string | undefined;
  let dryRun = false;
  let updatedBy = 'cli:import-pack';

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === undefined || arg === '--') {
      continue;
    }

    if (arg === '--dry-run') {
      dryRun = true;
      continue;
    }

    if (arg === '--updated-by') {
      const next = argv[i + 1];
      if (!next || next.trim().length === 0) {
        throw new Error('--updated-by requires a non-empty actor identifier');
      }
      updatedBy = next.trim();
      i += 1;
      continue;
    }

    if (arg.startsWith('--')) {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }

    if (packDir !== undefined) {
      throw new Error(`Unexpected extra positional argument: ${arg}`);
    }
    packDir = arg;
  }

  if (!packDir) {
    throw new Error('Pack directory path is required');
  }

  return {
    packDir,
    dryRun,
    updatedBy,
  };
}

async function runCli(): Promise<void> {
  const args = parseImportPackArgs(process.argv.slice(2));
  const resolvedPackDir = path.resolve(process.cwd(), args.packDir);
  const container = createContainer();

  try {
    const result = await container.useCases.catalog.importPack.execute({
      packDir: resolvedPackDir,
      dryRun: args.dryRun,
      updatedBy: args.updatedBy,
    });

    const modeTag = result.dryRun ? '[DRY-RUN]' : '[COMMITTED]';
    console.log(
      `[import:pack] ${modeTag} pack="${result.packName ?? path.basename(resolvedPackDir)}" items=${result.itemCount} assetsUploaded=${result.assetsUploaded}/${result.plannedAssetUploads} slugs=${result.slugs.join(',')}`,
    );
  } finally {
    container.close();
  }
}

const isEntryPoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntryPoint) {
  runCli().catch((error: unknown) => {
    console.error('[import:pack] Fatal error:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
