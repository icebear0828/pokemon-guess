import type { DateKey } from '@pokemon/shared';
import type { PokemonEntry } from '../catalog/PokemonEntry.js';
import { DomainError } from '../shared/DomainError.js';
import type { HmacSignerPort } from '../shared/ports.js';

const SHANGHAI_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const DAILY_LOOKBACK_DAYS = 30;

export function getShanghaiDateKey(date: Date = new Date()): DateKey {
  return SHANGHAI_DATE_FORMATTER.format(date);
}

export function shiftDateKey(dateKey: DateKey, deltaDays: number): DateKey {
  const parts = dateKey.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  const utcDate = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = utcDate.getUTCFullYear();
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeDailyMaskSeed(
  signer: HmacSignerPort,
  dailySecret: string,
  dateKey: DateKey,
  slug: string,
): string {
  return signer.hmacSha256Hex(dailySecret, `mask:${dateKey}:${slug}`).slice(0, 24);
}

export function selectDailyPokemon(params: {
  readonly pool: readonly PokemonEntry[];
  readonly recentSlugs: ReadonlySet<string>;
  readonly dateKey: DateKey;
  readonly dailySecret: string;
  readonly signer: HmacSignerPort;
}): PokemonEntry {
  if (params.pool.length === 0) {
    throw new DomainError(
      'UNAVAILABLE',
      'CATALOG_EMPTY',
      '图鉴数据为空，请先执行 PokéAPI 同步脚本加载宝可梦数据。',
    );
  }

  const sortedPool = [...params.pool].sort((a, b) => a.slug.localeCompare(b.slug));
  const eligible = sortedPool.filter((entry) => !params.recentSlugs.has(entry.slug));
  const candidates = eligible.length > 0 ? eligible : sortedPool;

  const hashUint32 = params.signer.hmacSha256Uint32(
    params.dailySecret,
    `daily:${params.dateKey}`,
  );
  const chosenIndex = hashUint32 % candidates.length;
  return candidates[chosenIndex]!;
}

export const DailySelectionPolicy = {
  lookbackDays: DAILY_LOOKBACK_DAYS,
  getShanghaiDateKey,
  shiftDateKey,
  computeDailyMaskSeed,
  selectDailyPokemon,
} as const;
