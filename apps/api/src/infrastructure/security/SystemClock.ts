import type { ClockPort } from '../../domain/shared/ports.js';

export class SystemClock implements ClockPort {
  now(): Date {
    return new Date();
  }
}
