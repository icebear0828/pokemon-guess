import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CatalogIndexResponseSchema,
  GameSessionResponseSchema,
  type PokemonBaseRecord,
} from '@pokemon/shared';
import { createContainer, type AppContainer } from '../../../src/composition/container.js';
import { loadEnv } from '../../../src/infrastructure/config/env.js';
import { createHttpApp } from '../../../src/interfaces/http/index.js';

async function createSolidBoxPng(r: number, g: number, b: number): Promise<Buffer> {
  const w = 160;
  const h = 160;
  const raw = Buffer.alloc(w * h * 4, 0);
  for (let y = 24; y < 136; y += 1) {
    for (let x = 24; x < 136; x += 1) {
      const idx = (y * w + x) * 4;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }
  return sharp(raw, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

const TEST_POKEMON: readonly PokemonBaseRecord[] = [
  {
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
    abilities: ['静电', '避雷针'],
    debutGames: ['红', '绿'],
    evolutionHintZh: '共 3 阶进化链，当前处于第 2 阶段（中间进化形态）',
    flavorTextsZh: ['皮卡丘双颊有电力袋，兴奋时比卡超会放出十万伏特。'],
    flavorTextsEn: ['Pikachu stores electricity in its cheek pouches.'],
    baseAssetKey: 'base/pikachu.png',
    syncedAt: '2026-12-11T00:00:00.000Z',
  },
  {
    slug: 'gengar',
    dexNumber: 94,
    formKey: 'default',
    isDefaultForm: true,
    generation: 1,
    regionZh: '关都地区',
    regionEn: 'Kanto',
    nameZhHans: '耿鬼',
    nameZhHant: '耿鬼',
    nameEn: 'Gengar',
    pinyin: 'genggui',
    pinyinInitials: 'gg',
    aliases: [],
    genusZh: '影子宝可梦',
    genusEn: 'Shadow Pokémon',
    types: ['ghost', 'poison'],
    stats: { hp: 60, atk: 65, def: 60, spa: 130, spd: 75, spe: 110, bst: 500 },
    abilities: ['诅咒之躯'],
    debutGames: ['红', '绿'],
    evolutionHintZh: '共 3 阶进化链，当前处于第 3 阶段（最终进化形态）',
    flavorTextsZh: ['耿鬼会潜伏在目标的影子里窃笑。'],
    flavorTextsEn: ['Gengar hides in shadows to steal warmth.'],
    baseAssetKey: 'base/gengar.png',
    syncedAt: '2026-12-11T00:00:00.000Z',
  },
  {
    slug: 'lucario',
    dexNumber: 448,
    formKey: 'default',
    isDefaultForm: true,
    generation: 4,
    regionZh: '神奥地区',
    regionEn: 'Sinnoh',
    nameZhHans: '路卡利欧',
    nameZhHant: '路卡利歐',
    nameEn: 'Lucario',
    pinyin: 'lukaliou',
    pinyinInitials: 'lklo',
    aliases: [],
    genusZh: '波导宝可梦',
    genusEn: 'Aura Pokémon',
    types: ['fighting', 'steel'],
    stats: { hp: 70, atk: 110, def: 70, spa: 115, spd: 70, spe: 90, bst: 525 },
    abilities: ['不屈之心', '精神力'],
    debutGames: ['钻石', '珍珠'],
    evolutionHintZh: '共 2 阶进化链，当前处于第 2 阶段（最终进化形态）',
    flavorTextsZh: ['路卡利欧能够操纵波导之力。'],
    flavorTextsEn: ['Lucario senses aura from afar.'],
    baseAssetKey: 'base/lucario.png',
    syncedAt: '2026-12-11T00:00:00.000Z',
  },
];

describe('Sessions & Catalog HTTP routes', () => {
  let tempDir: string;
  let container: AppContainer;
  let app: ReturnType<typeof createHttpApp>;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'pokemon-http-sessions-'));
    const env = loadEnv({
      NODE_ENV: 'test',
      DB_PATH: ':memory:',
      ASSETS_DIR: tempDir,
      DAILY_SECRET: 'routes-daily-secret-123456',
      SESSION_SECRET: 'routes-session-secret-123456',
    });

    container = createContainer({
      env,
      clock: { now: () => new Date('2026-12-11T04:00:00.000Z') },
    });
    app = createHttpApp(container);

    await container.repositories.catalog.upsertBaseMany(TEST_POKEMON);
    await container.adapters.assets.put('base/pikachu.png', await createSolidBoxPng(245, 200, 30), 'image/png');
    await container.adapters.assets.put('base/gengar.png', await createSolidBoxPng(140, 80, 210), 'image/png');
    await container.adapters.assets.put('base/lucario.png', await createSolidBoxPng(50, 130, 235), 'image/png');
  });

  afterEach(async () => {
    container.close();
    await rm(tempDir, { recursive: true, force: true });
  });

  it('serves /api/health and cached spoiler-safe /api/catalog/index with ETag 304 support', async () => {
    const healthRes = await app.request('/api/health');
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as Record<string, unknown>;
    expect(health.ok).toBe(true);
    expect(health.pokemonCount).toBe(3);

    const idxRes = await app.request('/api/catalog/index');
    expect(idxRes.status).toBe(200);
    const etag = idxRes.headers.get('etag');
    expect(etag).toBeTruthy();

    const body = CatalogIndexResponseSchema.parse(await idxRes.json());
    expect(body.total).toBe(3);

    const firstItem = body.items[0] as Record<string, unknown>;
    expect(Object.keys(firstItem).sort()).toEqual([
      'dexNumber',
      'generation',
      'nameEn',
      'nameZhHans',
      'nameZhHant',
      'pinyin',
      'pinyinInitials',
      'slug',
    ]);

    const notModifiedRes = await app.request('/api/catalog/index', {
      headers: { 'If-None-Match': etag! },
    });
    expect(notModifiedRes.status).toBe(304);
  });

  it('enforces anti-spoiler 403 image gates, opaque HMAC ETag, progressive Lv1..Lv6 clues, redaction, and reveal unlock', async () => {
    const guestHeaders = {
      'Content-Type': 'application/json',
      'X-Guest-Token': 'guest_route_flow_1',
    };

    const createRes = await app.request('/api/sessions', {
      method: 'POST',
      headers: guestHeaders,
      body: JSON.stringify({ mode: 'endless', difficulty: 'normal', generations: [4] }),
    });
    expect(createRes.status).toBe(201);
    const session1 = GameSessionResponseSchema.parse(await createRes.json());
    expect(session1.currentStep).toBe(1);
    expect(session1.answer).toBeUndefined();
    expect(session1.clues).toEqual({});

    // Step 1 image returns valid PNG with strictly opaque 32-hex HMAC ETag (never leaks slug)
    const img1Res = await app.request(`/api/sessions/${session1.id}/image?step=1`);
    expect(img1Res.status).toBe(200);
    expect(img1Res.headers.get('content-type')).toBe('image/png');
    const img1Etag = img1Res.headers.get('etag') ?? '';
    expect(img1Etag).toMatch(/^"[0-9a-f]{32}"$/);
    expect(img1Etag.toLowerCase()).not.toContain('lucario');
    const img1Buf = Buffer.from(await img1Res.arrayBuffer());
    expect(img1Buf.subarray(0, 4).toString('hex')).toBe('89504e47');

    // Step 2 & reveal MUST return 403 while on step 1
    expect((await app.request(`/api/sessions/${session1.id}/image?step=2`)).status).toBe(403);
    expect((await app.request(`/api/sessions/${session1.id}/image?step=reveal`)).status).toBe(403);

    // Another guest cannot hijack this session
    expect(
      (
        await app.request(`/api/sessions/${session1.id}`, {
          headers: { 'X-Guest-Token': 'guest_other_attacker' },
        })
      ).status,
    ).toBe(403);

    // Wrong guess advances to step 2
    const wrongRes = await app.request(`/api/sessions/${session1.id}/guess`, {
      method: 'POST',
      headers: guestHeaders,
      body: JSON.stringify({ pokemonSlug: 'pikachu' }),
    });
    expect(wrongRes.status).toBe(200);
    const session2 = GameSessionResponseSchema.parse(await wrongRes.json());
    expect(session2.currentStep).toBe(2);
    expect(session2.clues.lv2?.generation).toBe(4);
    expect(session2.answer).toBeUndefined();

    // Duplicate wrong guess returns 409
    expect(
      (
        await app.request(`/api/sessions/${session1.id}/guess`, {
          method: 'POST',
          headers: guestHeaders,
          body: JSON.stringify({ pokemonSlug: 'pikachu' }),
        })
      ).status,
    ).toBe(409);

    // Advance via hints to step 3, 4, 5
    await app.request(`/api/sessions/${session1.id}/hint`, { method: 'POST', headers: guestHeaders });
    const img3Buf = Buffer.from(
      await (await app.request(`/api/sessions/${session1.id}/image?step=3`)).arrayBuffer(),
    );

    await app.request(`/api/sessions/${session1.id}/hint`, { method: 'POST', headers: guestHeaders });
    const img4Buf = Buffer.from(
      await (await app.request(`/api/sessions/${session1.id}/image?step=4`)).arrayBuffer(),
    );
    expect(img3Buf.equals(img4Buf)).toBe(false);

    const step5Res = await app.request(`/api/sessions/${session1.id}/hint`, {
      method: 'POST',
      headers: guestHeaders,
    });
    const session5 = GameSessionResponseSchema.parse(await step5Res.json());
    expect(session5.currentStep).toBe(5);
    expect(session5.clues.lv5?.flavorTextZh).toBeTruthy();
    expect(session5.clues.lv5?.flavorTextZh).not.toContain('路卡利欧');
    expect(session5.clues.lv5?.flavorTextEn?.toLowerCase()).not.toContain('lucario');

    // Correct guess wins 300 points and unlocks reveal image + unredacted answer
    const winRes = await app.request(`/api/sessions/${session1.id}/guess`, {
      method: 'POST',
      headers: guestHeaders,
      body: JSON.stringify({ pokemonSlug: 'lucario' }),
    });
    expect(winRes.status).toBe(200);
    const won = GameSessionResponseSchema.parse(await winRes.json());
    expect(won.status).toBe('won');
    expect(won.score).toBe(300);
    expect(won.answer?.slug).toBe('lucario');
    expect(won.answer?.flavorTextZh).toContain('路卡利欧');

    const revealRes = await app.request(`/api/sessions/${session1.id}/image?step=reveal`);
    expect(revealRes.status).toBe(200);
    expect(Buffer.from(await revealRes.arrayBuffer()).subarray(0, 4).toString('hex')).toBe('89504e47');

    // Guessing on finished session returns 409
    expect(
      (
        await app.request(`/api/sessions/${session1.id}/guess`, {
          method: 'POST',
          headers: guestHeaders,
          body: JSON.stringify({ pokemonSlug: 'gengar' }),
        })
      ).status,
    ).toBe(409);
  });

  it('keeps daily challenge idempotent per guest token and locks normal difficulty', async () => {
    const headers = {
      'Content-Type': 'application/json',
      'X-Guest-Token': 'guest_daily_abc',
    };

    const firstRes = await app.request('/api/sessions', {
      method: 'POST',
      headers,
      body: JSON.stringify({ mode: 'daily', difficulty: 'easy' }),
    });
    expect(firstRes.status).toBe(201);
    const first = GameSessionResponseSchema.parse(await firstRes.json());
    expect(first.difficulty).toBe('normal');
    expect(first.dateKey).toBe('2026-12-11');

    const secondRes = await app.request('/api/sessions', {
      method: 'POST',
      headers,
      body: JSON.stringify({ mode: 'daily', difficulty: 'hard' }),
    });
    expect(secondRes.status).toBe(200);
    const second = GameSessionResponseSchema.parse(await secondRes.json());
    expect(second.id).toBe(first.id);
  });
});
