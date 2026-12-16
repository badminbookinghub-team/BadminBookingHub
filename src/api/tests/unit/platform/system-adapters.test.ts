/** Spec 03 S03-1 … S03-3: system adapters. */
import { describe, expect, it } from 'vitest';
import { BcryptPasswordHasher } from '../../../src/adapters/system/bcrypt-password-hasher.js';
import { SystemClock } from '../../../src/adapters/system/system-clock.js';
import { UuidGenerator } from '../../../src/adapters/system/uuid-generator.js';

describe('S03-1 BcryptPasswordHasher (NFR-06, ADR-003)', () => {
  const hasher = new BcryptPasswordHasher(12);

  it('produces a salted 60-character bcrypt hash at the configured cost', async () => {
    const hash = await hasher.hash('abc12345');
    expect(hash).toHaveLength(60);
    expect(hash.startsWith('$2b$12$')).toBe(true);
    expect(hash).not.toContain('abc12345');
  });

  it('gives different hashes for the same password (unique salt)', async () => {
    const [a, b] = await Promise.all([hasher.hash('abc12345'), hasher.hash('abc12345')]);
    expect(a).not.toBe(b);
  });

  it('verifies the right password only', async () => {
    const hash = await hasher.hash('abc12345');
    await expect(hasher.verify('abc12345', hash)).resolves.toBe(true);
    await expect(hasher.verify('abc12346', hash)).resolves.toBe(false);
  });

  it.each([9, 0, 10.5])('refuses cost %s', (cost) => {
    expect(() => new BcryptPasswordHasher(cost)).toThrow(RangeError);
  });

  it('accepts the NFR-06 minimum cost 10', async () => {
    const hash = await new BcryptPasswordHasher(10).hash('abc12345');
    expect(hash.startsWith('$2b$10$')).toBe(true);
  });
});

describe('S03-2 UuidGenerator', () => {
  it('returns distinct version-4 UUIDs', () => {
    const ids = new UuidGenerator();
    const values = new Set(Array.from({ length: 100 }, () => ids.next()));
    expect(values.size).toBe(100);
    for (const v of values) {
      expect(v).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });
});

describe('S03-3 SystemClock', () => {
  it('returns the current instant', () => {
    const before = Date.now();
    const now = new SystemClock().now().getTime();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
  });
});
