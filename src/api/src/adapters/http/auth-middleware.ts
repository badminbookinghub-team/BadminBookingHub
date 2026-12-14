import type { NextFunction, Request, RequestHandler, Response } from 'express';
import {
  SessionInvalidError,
  type AuthContext,
  type AuthService,
} from '../../application/accounts/auth-service.js';
import type { Role } from '../../domain/types.js';
import { readCookie, SESSION_COOKIE } from './cookies.js';
import { ForbiddenError, UnauthenticatedError } from './http-errors.js';

/** The authenticated caller of the current request, set by `requireAuth`. */
export function authOf(res: Response): AuthContext {
  const auth = (res.locals as { auth?: AuthContext }).auth;
  if (auth === undefined) {
    throw new UnauthenticatedError();
  }
  return auth;
}

/** Validates the server-side session on every protected request (PA3 §3.4, NFR-16, AC-01.11). */
export function requireAuth(auth: AuthService): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const sessionId = readCookie(req, SESSION_COOKIE);
    if (sessionId === null) {
      next(new UnauthenticatedError());
      return;
    }
    auth.authenticate(sessionId).then(
      (context) => {
        (res.locals as { auth?: AuthContext }).auth = context;
        next();
      },
      (error: unknown) => {
        next(error instanceof SessionInvalidError ? new UnauthenticatedError() : error);
      },
    );
  };
}

/** Allows only the listed roles (FR-03, AC-01.9). Must follow `requireAuth`. */
export function requireRole(...roles: readonly Role[]): RequestHandler {
  return (_req, res, next) => {
    next(roles.includes(authOf(res).role) ? undefined : new ForbiddenError());
  };
}
