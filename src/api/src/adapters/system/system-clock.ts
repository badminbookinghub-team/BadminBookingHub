import type { Clock } from '../../ports/clock.js';

/** Wall-clock time of the server. */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
