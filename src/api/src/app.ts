import express, { type Express } from 'express';

/**
 * Builds the Express application. Routes are mounted under /api/v1 (blueprint §6, D-06).
 * Dependencies are passed in by the composition root as modules are added.
 */
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/api/v1/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
