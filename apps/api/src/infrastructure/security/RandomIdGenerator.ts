import { randomBytes, randomInt as nodeRandomInt, randomUUID } from 'node:crypto';
import type { IdGeneratorPort } from '../../domain/shared/ports.js';

export class RandomIdGenerator implements IdGeneratorPort {
  nextUuid(): string {
    return randomUUID();
  }

  randomHex(byteLength: number): string {
    return randomBytes(byteLength).toString('hex');
  }

  randomBase64Url(byteLength: number): string {
    return randomBytes(byteLength).toString('base64url');
  }

  randomInt(maxExclusive: number): number {
    if (maxExclusive <= 1) {
      return 0;
    }
    return nodeRandomInt(0, maxExclusive);
  }
}
