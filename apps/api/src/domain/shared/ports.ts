export interface ClockPort {
  now(): Date;
}

export interface IdGeneratorPort {
  nextUuid(): string;
  randomHex(byteLength: number): string;
  randomBase64Url(byteLength: number): string;
  randomInt(maxExclusive: number): number;
}

export interface HmacSignerPort {
  hmacSha256Hex(secret: string, message: string): string;
  hmacSha256Uint32(secret: string, message: string): number;
  sha256Hex(data: string | Uint8Array): string;
  sha256Uint32(message: string): number;
  constantTimeEqual(a: string, b: string): boolean;
}
