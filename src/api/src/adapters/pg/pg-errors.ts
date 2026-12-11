import { SlotTakenError } from '../../domain/errors.js';

interface PgError {
  code?: unknown;
  constraint?: unknown;
}

const isPgError = (e: unknown): e is PgError => typeof e === 'object' && e !== null && 'code' in e;

/**
 * Translates PostgreSQL errors that carry business meaning into domain errors (PA3 §4.6 LSP):
 * an exclusion violation of excl_bookings_no_overlap means the slot is taken (ADR-001, BR-03).
 * Every other error is returned unchanged.
 */
export function pgErrorToDomain(error: unknown): unknown {
  if (
    isPgError(error) &&
    error.code === '23P01' &&
    error.constraint === 'excl_bookings_no_overlap'
  ) {
    return new SlotTakenError();
  }
  return error;
}
