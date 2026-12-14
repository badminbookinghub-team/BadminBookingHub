import type { Court } from '../domain/court.js';

/** Persistence of courts (PA3 §4.2 CourtRepository). */
export interface CourtRepository {
  findById(id: string): Promise<Court | null>;
  /** Locks the court row until the end of the unit of work (UC-19 step 5, booking creation; D-16, D-22). */
  findByIdForUpdate(id: string): Promise<Court | null>;
  listAll(): Promise<Court[]>;
  listActive(): Promise<Court[]>;
  /** Inserts a court; a duplicate name is reported as the "name taken" field violation. */
  insert(court: Court, now: Date): Promise<void>;
  save(court: Court, now: Date): Promise<void>;
}
