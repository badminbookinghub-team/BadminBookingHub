import {
  InvalidCredentialsError,
  InvalidTransitionError,
  LoginLockedError,
  NotFoundError,
  PriceChangedError,
  RuleViolationError,
  SlotTakenError,
} from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import {
  ForbiddenError,
  HTTP_MSG,
  UnauthenticatedError,
  UnsupportedMediaTypeError,
} from './http-errors.js';

/** Error body of every failed API response (DECISIONS D-06). */
export interface ErrorBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly fields?: Readonly<Record<string, string>>;
    readonly currentPriceVnd?: number;
    readonly lockedUntil?: string;
    readonly bookings?: readonly unknown[];
    readonly details?: Readonly<Record<string, string>>;
  };
}

export interface HttpError {
  readonly status: number;
  readonly body: ErrorBody;
  /** True when the error is unexpected and must be logged on the server. */
  readonly unexpected: boolean;
}

const expected = (status: number, code: string, message: string): HttpError => ({
  status,
  body: { error: { code, message } },
  unexpected: false,
});

/** True for the body-parser error raised by malformed JSON. */
function isJsonParseError(error: unknown): boolean {
  return error instanceof SyntaxError && 'type' in error && error.type === 'entity.parse.failed';
}

/** Translates any thrown value into an HTTP status and body (PA3 §3.4 ErrorMapper; spec 03 §2). */
export function toHttpError(error: unknown): HttpError {
  if (error instanceof RuleViolationError) {
    const fields: Record<string, string> = {};
    for (const v of error.violations) {
      if (v.field !== undefined && !(v.field in fields)) {
        fields[v.field] = v.message;
      }
    }
    const details = error.violations[0]?.details;
    const body: ErrorBody = {
      error: {
        code: error.code,
        message: error.message,
        ...(Object.keys(fields).length > 0 ? { fields } : {}),
        ...(details === undefined ? {} : { details }),
      },
    };
    return { status: 400, body, unexpected: false };
  }
  if (error instanceof InvalidTransitionError) return expected(400, error.code, error.message);
  if (error instanceof InvalidCredentialsError) return expected(401, error.code, error.message);
  if (error instanceof UnauthenticatedError) return expected(401, error.code, error.message);
  if (error instanceof ForbiddenError) return expected(403, error.code, error.message);
  if (error instanceof NotFoundError) return expected(404, error.code, error.message);
  if (error instanceof SlotTakenError) return expected(409, error.code, error.message);
  if (error instanceof PriceChangedError) {
    return {
      status: 409,
      body: {
        error: {
          code: error.code,
          message: error.message,
          currentPriceVnd: error.currentPrice.vnd,
        },
      },
      unexpected: false,
    };
  }
  if (error instanceof LoginLockedError) {
    return {
      status: 429,
      body: {
        error: {
          code: error.code,
          message: error.message,
          lockedUntil: error.lockedUntil.toISOString(),
        },
      },
      unexpected: false,
    };
  }
  if (error instanceof UnsupportedMediaTypeError) return expected(415, error.code, error.message);
  if (isJsonParseError(error)) return expected(400, 'MALFORMED_REQUEST', HTTP_MSG.malformed);
  return {
    status: 500,
    body: { error: { code: 'INTERNAL_ERROR', message: HTTP_MSG.internal } },
    unexpected: true,
  };
}

/** Body of the 404 for an unknown API route. */
export const ROUTE_NOT_FOUND: ErrorBody = { error: { code: 'NOT_FOUND', message: MSG.notFound } };
