import { Session } from '../../domain/session.js';
import type { SessionRepository } from '../../ports/session-repository.js';
import type { PgUnitOfWork } from './pg-unit-of-work.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface SessionRow {
  session_id: string;
  user_id: string;
  created_at: Date;
  ended_at: Date | null;
}

/** PostgreSQL implementation of SessionRepository (ADR-003). */
export class PgSessionRepository implements SessionRepository {
  constructor(private readonly uow: PgUnitOfWork) {}

  async insert(session: Session): Promise<void> {
    await this.uow
      .db()
      .query(
        'INSERT INTO sessions (session_id, user_id, created_at, ended_at) VALUES ($1, $2, $3, $4)',
        [session.id, session.userId, session.createdAt, session.getEndedAt()],
      );
  }

  async findById(id: string): Promise<Session | null> {
    // A cookie value that is not a UUID cannot name a session (and must not reach the uuid cast).
    if (!UUID.test(id)) return null;
    const { rows } = await this.uow
      .db()
      .query<SessionRow>(
        'SELECT session_id, user_id, created_at, ended_at FROM sessions WHERE session_id = $1',
        [id],
      );
    const row = rows[0];
    return row === undefined
      ? null
      : Session.reconstitute({
          id: row.session_id,
          userId: row.user_id,
          createdAt: row.created_at,
          endedAt: row.ended_at,
        });
  }

  async end(id: string, at: Date): Promise<void> {
    if (!UUID.test(id)) return;
    // GREATEST keeps the CHECK ended_at >= created_at even if the clock is behind the login time.
    await this.uow
      .db()
      .query(
        'UPDATE sessions SET ended_at = GREATEST($2::timestamptz, created_at) WHERE session_id = $1 AND ended_at IS NULL',
        [id, at],
      );
  }

  async endAllForUser(userId: string, at: Date): Promise<void> {
    await this.uow
      .db()
      .query(
        'UPDATE sessions SET ended_at = GREATEST($2::timestamptz, created_at) WHERE user_id = $1 AND ended_at IS NULL',
        [userId, at],
      );
  }
}
