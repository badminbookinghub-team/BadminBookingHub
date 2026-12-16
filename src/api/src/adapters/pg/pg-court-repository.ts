import { Court, type CourtStatus } from '../../domain/court.js';
import { RuleViolationError } from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import { LocalTime, OpeningHours } from '../../domain/opening-hours.js';
import type { CourtRepository } from '../../ports/court-repository.js';
import type { PgUnitOfWork } from './pg-unit-of-work.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface CourtRow {
  court_id: string;
  name: string;
  location: string;
  capacity: number;
  surface_type: string;
  status: CourtStatus;
  open_time: string;
  close_time: string;
}

const COLUMNS = `court_id, name, location, capacity, surface_type, status,
  to_char(open_time, 'HH24:MI') AS open_time, to_char(close_time, 'HH24:MI') AS close_time`;

const toCourt = (r: CourtRow): Court =>
  Court.reconstitute({
    id: r.court_id,
    name: r.name,
    location: r.location,
    capacity: r.capacity,
    surfaceType: r.surface_type,
    status: r.status,
    openingHours: new OpeningHours(LocalTime.parse(r.open_time), LocalTime.parse(r.close_time)),
  });

const isDuplicateName = (e: unknown): boolean =>
  typeof e === 'object' &&
  e !== null &&
  (e as { code?: unknown }).code === '23505' &&
  (e as { constraint?: unknown }).constraint === 'courts_name_key';

/** PostgreSQL implementation of CourtRepository (PA3 PgCourtRepository). */
export class PgCourtRepository implements CourtRepository {
  constructor(private readonly uow: PgUnitOfWork) {}

  async findById(id: string): Promise<Court | null> {
    return this.findOne(id, '');
  }

  async findByIdForUpdate(id: string): Promise<Court | null> {
    return this.findOne(id, 'FOR UPDATE');
  }

  async listAll(): Promise<Court[]> {
    const { rows } = await this.uow
      .db()
      .query<CourtRow>(`SELECT ${COLUMNS} FROM courts ORDER BY name`);
    return rows.map(toCourt);
  }

  async listActive(): Promise<Court[]> {
    const { rows } = await this.uow
      .db()
      .query<CourtRow>(`SELECT ${COLUMNS} FROM courts WHERE status = 'ACTIVE' ORDER BY name`);
    return rows.map(toCourt);
  }

  async insert(court: Court, now: Date): Promise<void> {
    const s = court.toSnapshot();
    try {
      await this.uow.db().query(
        `INSERT INTO courts (court_id, name, location, capacity, surface_type, status, open_time, close_time,
                             created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)`,
        [
          s.id,
          s.name,
          s.location,
          s.capacity,
          s.surfaceType,
          s.status,
          s.openingHours.open.toString(),
          s.openingHours.close.toString(),
          now,
        ],
      );
    } catch (error) {
      if (isDuplicateName(error))
        throw RuleViolationError.single('COURT_NAME_TAKEN', MSG.courtNameTaken, 'name');
      throw error;
    }
  }

  async save(court: Court, now: Date): Promise<void> {
    const s = court.toSnapshot();
    try {
      await this.uow.db().query(
        `UPDATE courts SET name = $2, location = $3, capacity = $4, surface_type = $5, status = $6,
                           open_time = $7, close_time = $8, updated_at = $9
          WHERE court_id = $1`,
        [
          s.id,
          s.name,
          s.location,
          s.capacity,
          s.surfaceType,
          s.status,
          s.openingHours.open.toString(),
          s.openingHours.close.toString(),
          now,
        ],
      );
    } catch (error) {
      if (isDuplicateName(error))
        throw RuleViolationError.single('COURT_NAME_TAKEN', MSG.courtNameTaken, 'name');
      throw error;
    }
  }

  private async findOne(id: string, lock: string): Promise<Court | null> {
    if (!UUID.test(id)) return null;
    const { rows } = await this.uow
      .db()
      .query<CourtRow>(`SELECT ${COLUMNS} FROM courts WHERE court_id = $1 ${lock}`, [id]);
    const row = rows[0];
    return row === undefined ? null : toCourt(row);
  }
}
