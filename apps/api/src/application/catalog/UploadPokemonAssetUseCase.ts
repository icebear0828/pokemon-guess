import type { AdminAssetUploadResponse } from '@pokemon/shared';
import type {
  AssetStoragePort,
  ImageValidatorPort,
  PokemonCatalogRepository,
} from '../../domain/catalog/ports.js';
import type { ImageMaskRendererPort } from '../../domain/game/ports.js';
import { DomainError } from '../../domain/shared/DomainError.js';
import type { HmacSignerPort } from '../../domain/shared/ports.js';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const MIN_IMAGE_DIM = 32;
const MAX_IMAGE_DIM = 4096;

export interface UploadPokemonAssetInput {
  readonly slug: string;
  readonly buffer: Buffer;
  readonly actorLabel: string;
}

export interface UploadPokemonAssetDeps {
  readonly catalog: PokemonCatalogRepository;
  readonly assets: AssetStoragePort;
  readonly imageValidator: ImageValidatorPort;
  readonly maskRenderer: ImageMaskRendererPort;
  readonly signer: HmacSignerPort;
}

export class UploadPokemonAssetUseCase {
  constructor(private readonly deps: UploadPokemonAssetDeps) {}

  async execute(input: UploadPokemonAssetInput): Promise<AdminAssetUploadResponse> {
    const detail = await this.deps.catalog.findDetailBySlug(input.slug);
    if (!detail) {
      throw new DomainError('NOT_FOUND', 'POKEMON_NOT_FOUND', `未找到宝可梦: ${input.slug}`);
    }

    if (input.buffer.length === 0) {
      throw new DomainError('VALIDATION', 'EMPTY_FILE', '上传文件不能为空');
    }
    if (input.buffer.length > MAX_UPLOAD_BYTES) {
      throw new DomainError('PAYLOAD_TOO_LARGE', 'FILE_TOO_LARGE', '图片体积不能超过 10MB');
    }

    const inspected = await this.deps.imageValidator.inspect(input.buffer);
    if (!inspected) {
      throw new DomainError(
        'UNSUPPORTED_MEDIA_TYPE',
        'UNSUPPORTED_MEDIA_TYPE',
        '仅支持 PNG 或 WebP 格式图片',
      );
    }

    if (
      inspected.width < MIN_IMAGE_DIM ||
      inspected.height < MIN_IMAGE_DIM ||
      inspected.width > MAX_IMAGE_DIM ||
      inspected.height > MAX_IMAGE_DIM
    ) {
      throw new DomainError(
        'VALIDATION',
        'INVALID_IMAGE_DIMENSIONS',
        `图片尺寸需在 ${MIN_IMAGE_DIM}x${MIN_IMAGE_DIM} 至 ${MAX_IMAGE_DIM}x${MAX_IMAGE_DIM} 像素之间（当前 ${inspected.width}x${inspected.height}）`,
      );
    }

    const previousAssetKey = detail.merged.assetKey;
    const previousAsset = await this.deps.assets.get(previousAssetKey);

    const shortHash = this.deps.signer.sha256Hex(input.buffer).slice(0, 12);
    const ext = inspected.contentType === 'image/webp' ? 'webp' : 'png';
    const customAssetKey = `custom/${input.slug}-${shortHash}.${ext}`;

    const putResult = await this.deps.assets.put(
      customAssetKey,
      input.buffer,
      inspected.contentType,
    );
    await this.deps.catalog.setCustomAssetKey(input.slug, putResult.assetKey, input.actorLabel);

    await this.deps.maskRenderer.invalidateForAsset({
      slug: input.slug,
      assetKey: previousAssetKey,
      assetEtag: previousAsset?.etag,
    });

    return {
      slug: input.slug,
      assetKey: putResult.assetKey,
      etag: putResult.etag,
      cacheInvalidated: true,
    };
  }
}
