import type { AssetStoragePort, PokemonCatalogRepository } from '../../domain/catalog/ports.js';
import type {
  GameSessionRepository,
  ImageMaskRendererPort,
} from '../../domain/game/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';
import type { HmacSignerPort } from '../../domain/shared/ports.js';

export interface GetSessionImageOutput {
  readonly buffer: Buffer;
  readonly contentType: 'image/png';
  readonly etag: string;
}

export interface GetSessionImageUseCaseDeps {
  readonly sessions: GameSessionRepository;
  readonly catalog: PokemonCatalogRepository;
  readonly assets: AssetStoragePort;
  readonly maskRenderer: ImageMaskRendererPort;
  readonly signer: HmacSignerPort;
  readonly sessionSecret: string;
}

export class GetSessionImageUseCase {
  constructor(private readonly deps: GetSessionImageUseCaseDeps) {}

  async execute(
    sessionId: string,
    rawStep: string | undefined,
  ): Promise<GetSessionImageOutput> {
    const session = await this.deps.sessions.findById(sessionId);
    if (!session) {
      throw new DomainError('NOT_FOUND', 'SESSION_NOT_FOUND', '对局不存在');
    }

    // Anti-spoiler gate enforced by GameSession aggregate root
    const maskRequest = session.getMaskRequest(rawStep);

    const pokemon = await this.deps.catalog.findBySlug(maskRequest.pokemonSlug);
    if (!pokemon) {
      throw new DomainError('NOT_FOUND', 'POKEMON_NOT_FOUND', '对局关联宝可梦不存在');
    }

    let resolvedAssetKey = pokemon.getAssetKey();
    let asset = await this.deps.assets.get(resolvedAssetKey);
    if (!asset && resolvedAssetKey !== pokemon.baseAssetKey) {
      asset = await this.deps.assets.get(pokemon.baseAssetKey);
      resolvedAssetKey = pokemon.baseAssetKey;
    }
    if (!asset) {
      throw new DomainError('NOT_FOUND', 'ASSET_NOT_FOUND', '宝可梦立绘文件缺失');
    }

    const rendered = await this.deps.maskRenderer.render({
      slug: pokemon.slug,
      assetKey: resolvedAssetKey,
      assetEtag: asset.etag,
      sourceBuffer: asset.buffer,
      maskMode: maskRequest.maskMode,
      maskSeed: maskRequest.maskSeed,
      transform: maskRequest.transform,
      revealRegions: pokemon.revealRegions,
    });

    // Strict anti-spoiler invariant: never expose slug/assetKey/raw cacheKey in ETag header
    const opaqueEtag = this.deps.signer
      .hmacSha256Hex(this.deps.sessionSecret, `${session.id}:${rendered.cacheKey}`)
      .slice(0, 32);

    return {
      buffer: rendered.buffer,
      contentType: rendered.contentType,
      etag: opaqueEtag,
    };
  }
}
