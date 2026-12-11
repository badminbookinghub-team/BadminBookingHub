import type { Express } from 'express';
import pg from 'pg';
import { createApp } from './app.js';
import type { AppConfig } from './config.js';

/** Everything the running process owns; `close()` releases it. */
export interface Runtime {
  readonly app: Express;
  close(): Promise<void>;
}

/**
 * Composition root (PA3 §4.1): the only place that instantiates concrete adapters and wires them
 * into services and controllers. Each module adds its wiring here.
 */
export function buildRuntime(config: AppConfig): Runtime {
  const pool = new pg.Pool({ connectionString: config.databaseUrl });
  const app = createApp({ appOrigin: config.appOrigin });
  return {
    app,
    close: () => pool.end(),
  };
}
