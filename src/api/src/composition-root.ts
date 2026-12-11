import type { Express } from 'express';
import pg from 'pg';
import { authRouter } from './adapters/http/auth-controller.js';
import { settingsRouter } from './adapters/http/settings-controller.js';
import { PgSettingsRepository } from './adapters/pg/pg-settings-repository.js';
import { PgSessionRepository } from './adapters/pg/pg-session-repository.js';
import { PgUnitOfWork } from './adapters/pg/pg-unit-of-work.js';
import { PgUserRepository } from './adapters/pg/pg-user-repository.js';
import { BcryptPasswordHasher } from './adapters/system/bcrypt-password-hasher.js';
import { SystemClock } from './adapters/system/system-clock.js';
import { UuidGenerator } from './adapters/system/uuid-generator.js';
import { createApp } from './app.js';
import { AuthService } from './application/accounts/auth-service.js';
import { SettingsService } from './application/settings/settings-service.js';
import type { AppConfig } from './config.js';
import type { Clock } from './ports/clock.js';

/** Everything the running process owns; `close()` releases it. */
export interface Runtime {
  readonly app: Express;
  readonly auth: AuthService;
  readonly settings: SettingsService;
  close(): Promise<void>;
}

export interface RuntimeOverrides {
  /** Replaces the system clock (PA4 §2.5: the test clock is injectable). */
  readonly clock?: Clock;
  readonly logError?: (error: unknown) => void;
}

/**
 * Composition root (PA3 §4.1): the only place that instantiates concrete adapters and wires them
 * into services and controllers.
 */
export function buildRuntime(config: AppConfig, overrides: RuntimeOverrides = {}): Runtime {
  const pool = new pg.Pool({ connectionString: config.databaseUrl });
  const uow = new PgUnitOfWork(pool);
  const clock = overrides.clock ?? new SystemClock();
  const ids = new UuidGenerator();
  const hasher = new BcryptPasswordHasher(config.bcryptCost);

  const auth = new AuthService(
    uow,
    new PgUserRepository(uow),
    new PgSessionRepository(uow),
    hasher,
    clock,
    ids,
  );

  const settings = new SettingsService(new PgSettingsRepository(uow), clock);

  const app = createApp({
    appOrigin: config.appOrigin,
    routers: [
      authRouter(auth, { secureCookie: config.sessionCookieSecure }),
      settingsRouter(auth, settings),
    ],
    ...(overrides.logError === undefined ? {} : { logError: overrides.logError }),
  });
  return { app, auth, settings, close: () => pool.end() };
}
