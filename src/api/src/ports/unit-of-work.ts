/**
 * Runs application work atomically (PA3 §4.6 Repository & Unit of Work, ADR-001).
 * Nested calls join the outer unit; an error rolls back everything done inside it.
 */
export interface UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T>;
}
