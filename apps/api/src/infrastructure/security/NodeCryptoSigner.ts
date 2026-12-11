import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { HmacSignerPort } from '../../domain/shared/ports.js';

export class NodeCryptoSigner implements HmacSignerPort {
  hmacSha256Hex(secret: string, message: string): string {
    return createHmac('sha256', secret).update(message).digest('hex');
  }

  hmacSha256Uint32(secret: string, message: string): number {
    return createHmac('sha256', secret).update(message).digest().readUInt32BE(0);
  }

  sha256Hex(data: string | Uint8Array): string {
    return createHash('sha256').update(data).digest('hex');
  }

  sha256Uint32(message: string): number {
    return createHash('sha256').update(message).digest().readUInt32BE(0);
  }

  constantTimeEqual(a: string, b: string): boolean {
    const aBuf = Buffer.from(a, 'utf8');
    const bBuf = Buffer.from(b, 'utf8');
    if (aBuf.length !== bBuf.length) {
      return false;
    }
    return timingSafeEqual(aBuf, bBuf);
  }
}
