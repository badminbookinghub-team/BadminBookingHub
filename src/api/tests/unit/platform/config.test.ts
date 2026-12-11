/** Spec 03 S03-9: configuration validation. */
import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../../../src/config.js';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  APP_ORIGIN: 'http://localhost:5173',
};

describe('S03-9 loadConfig', () => {
  it('applies the defaults of blueprint §8', () => {
    expect(loadConfig(base)).toEqual({
      nodeEnv: 'development',
      databaseUrl: base.DATABASE_URL,
      port: 3000,
      host: '127.0.0.1',
      appOrigin: 'http://localhost:5173',
      sessionCookieSecure: false,
      bcryptCost: 12,
      schedulerIntervalMs: 60_000,
    });
  });

  it('defaults the session cookie to Secure in production (ADR-003, NFR-05)', () => {
    expect(loadConfig({ ...base, NODE_ENV: 'production' }).sessionCookieSecure).toBe(true);
  });

  it('normalises the origin', () => {
    expect(loadConfig({ ...base, APP_ORIGIN: 'https://bbh.example.com/' }).appOrigin).toBe(
      'https://bbh.example.com',
    );
  });

  it.each([
    ['missing DATABASE_URL', { APP_ORIGIN: base.APP_ORIGIN }],
    ['missing APP_ORIGIN', { DATABASE_URL: base.DATABASE_URL }],
    ['relative APP_ORIGIN', { ...base, APP_ORIGIN: 'localhost:5173' }],
    ['non-http APP_ORIGIN', { ...base, APP_ORIGIN: 'ftp://example.com' }],
    ['BCRYPT_COST below NFR-06 minimum', { ...base, BCRYPT_COST: '9' }],
    ['non-integer PORT', { ...base, PORT: 'abc' }],
    ['F08 enabled (D-09)', { ...base, DEPOSIT_ENABLED: 'true' }],
    ['invalid boolean', { ...base, SESSION_COOKIE_SECURE: 'yes' }],
    ['scheduler interval too short', { ...base, SCHEDULER_INTERVAL_MS: '10' }],
  ])('rejects %s', (_label, env) => {
    expect(() => loadConfig(env)).toThrow(ConfigError);
  });

  it('accepts DEPOSIT_ENABLED=false explicitly', () => {
    expect(() => loadConfig({ ...base, DEPOSIT_ENABLED: 'false' })).not.toThrow();
  });
});
