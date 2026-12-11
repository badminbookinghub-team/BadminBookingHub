import express, { type ErrorRequestHandler, type Express, type Router } from 'express';
import { csrfGuard } from './adapters/http/csrf-guard.js';
import { ROUTE_NOT_FOUND, toHttpError } from './adapters/http/error-mapper.js';

export interface AppOptions {
  /** Allowed origin for state-changing requests (D-07). */
  readonly appOrigin: string;
  /** Module routers, each mounted under /api/v1 (blueprint §6). */
  readonly routers?: readonly Router[];
  /** Receives unexpected errors (HTTP 500) for server-side logging. */
  readonly logError?: (error: unknown) => void;
}

/** Builds the Express application: CSRF guard → JSON body → module routes → 404 → ErrorMapper. */
export function createApp(options: AppOptions): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', csrfGuard(options.appOrigin));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/v1/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  for (const router of options.routers ?? []) {
    app.use('/api/v1', router);
  }

  app.use('/api', (_req, res) => {
    res.status(404).json(ROUTE_NOT_FOUND);
  });

  const logError = options.logError ?? ((error: unknown) => console.error(error));
  const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
    const http = toHttpError(error);
    if (http.unexpected) {
      logError(error);
    }
    res.status(http.status).json(http.body);
  };
  app.use(errorHandler);
  return app;
}
