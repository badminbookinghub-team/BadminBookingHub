import { randomUUID } from 'node:crypto';
import type { IdGenerator } from '../../ports/id-generator.js';

/** Random RFC 4122 version-4 UUIDs. */
export class UuidGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}
