import type { RequestHandler } from 'express';
import { ForbiddenError, UnsupportedMediaTypeError } from './http-errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function originOf(value: string | undefined): string | null {
  if (value === undefined || value === '') return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * CSRF protection for state-changing requests in addition to SameSite=Lax (ADR-003, DECISIONS D-07):
 * the Origin (or else Referer) must equal the application origin, and a request body must be JSON.
 */
export function csrfGuard(appOrigin: string): RequestHandler {
  const expectedOrigin = new URL(appOrigin).origin;
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }
    const origin = originOf(req.get('origin')) ?? originOf(req.get('referer'));
    if (origin !== expectedOrigin) {
      next(new ForbiddenError());
      return;
    }
    const hasBody =
      req.get('transfer-encoding') !== undefined || Number(req.get('content-length') ?? '0') > 0;
    if (hasBody && !req.is('application/json')) {
      next(new UnsupportedMediaTypeError());
      return;
    }
    next();
  };
}
