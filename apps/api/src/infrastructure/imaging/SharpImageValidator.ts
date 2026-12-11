import sharp from 'sharp';
import type { ImageInspectionResult, ImageValidatorPort } from '../../domain/catalog/ports.js';
import { detectImageContentType } from '../storage/assetUtils.js';

export class SharpImageValidator implements ImageValidatorPort {
  async inspect(buffer: Buffer): Promise<ImageInspectionResult | null> {
    const contentType = detectImageContentType(buffer);
    if (contentType === null) {
      return null;
    }

    try {
      const metadata = await sharp(buffer).metadata();
      if (!metadata.width || !metadata.height) {
        return null;
      }
      return {
        contentType,
        width: metadata.width,
        height: metadata.height,
      };
    } catch {
      return null;
    }
  }
}
