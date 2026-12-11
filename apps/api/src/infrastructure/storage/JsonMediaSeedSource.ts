import fs from 'node:fs/promises';
import { z } from 'zod';
import {
  MediaAppearanceSeedEntrySchema,
  type MediaAppearanceSeedEntry,
} from '@pokemon/shared';
import type { MediaSeedSourcePort } from '../../domain/catalog/ports.js';

const MediaSeedFileSchema = z.array(MediaAppearanceSeedEntrySchema);

export class JsonMediaSeedSource implements MediaSeedSourcePort {
  constructor(private readonly defaultSeedPath: string) {}

  async loadEntries(seedPath?: string): Promise<readonly MediaAppearanceSeedEntry[]> {
    const resolvedPath = seedPath ?? this.defaultSeedPath;
    const raw = await fs.readFile(resolvedPath, 'utf8');
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch (error) {
      throw new Error(`Failed to parse media seed JSON at ${resolvedPath}: ${String(error)}`);
    }
    return MediaSeedFileSchema.parse(parsedJson);
  }
}
