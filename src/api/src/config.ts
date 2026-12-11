import { MIN_BCRYPT_COST } from './adapters/system/bcrypt-password-hasher.js';

/** Validated runtime configuration (blueprint §8, spec 03 §4). */
export interface AppConfig {
  readonly nodeEnv: string;
  readonly databaseUrl: string;
  readonly port: number;
  readonly host: string;
  readonly appOrigin: string;
  readonly sessionCookieSecure: boolean;
  readonly bcryptCost: number;
  readonly schedulerIntervalMs: number;
}

/** Operator-facing configuration problem; the message is never shown to end users. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

type Env = Readonly<Record<string, string | undefined>>;

function integer(env: Env, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new ConfigError(`${name} must be an integer between ${String(min)} and ${String(max)}`);
  }
  return value;
}

function boolean(env: Env, name: string, fallback: boolean): boolean {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  throw new ConfigError(`${name} must be "true" or "false"`);
}

function required(env: Env, name: string): string {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') {
    throw new ConfigError(`${name} is required`);
  }
  return raw.trim();
}

export function loadConfig(env: Env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const appOrigin = required(env, 'APP_ORIGIN');
  let parsed: URL;
  try {
    parsed = new URL(appOrigin);
  } catch {
    throw new ConfigError('APP_ORIGIN must be an absolute http(s) origin');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new ConfigError('APP_ORIGIN must be an absolute http(s) origin');
  }
  if (boolean(env, 'DEPOSIT_ENABLED', false)) {
    throw new ConfigError(
      'DEPOSIT_ENABLED=true is not supported: F08 deposit payment is not built (D-09)',
    );
  }
  return {
    nodeEnv,
    databaseUrl: required(env, 'DATABASE_URL'),
    port: integer(env, 'PORT', 3000, 1, 65_535),
    host: env.HOST?.trim() || '127.0.0.1',
    appOrigin: parsed.origin,
    sessionCookieSecure: boolean(env, 'SESSION_COOKIE_SECURE', nodeEnv === 'production'),
    bcryptCost: integer(env, 'BCRYPT_COST', 12, MIN_BCRYPT_COST, 15),
    schedulerIntervalMs: integer(env, 'SCHEDULER_INTERVAL_MS', 60_000, 1000, 86_400_000),
  };
}
