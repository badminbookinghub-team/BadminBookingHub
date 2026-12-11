import type { Session } from '../domain/session.js';

/** Server-side sessions (ADR-003). */
export interface SessionRepository {
  insert(session: Session): Promise<void>;
  findById(id: string): Promise<Session | null>;
  /** Sets ended_at if the session is still open. */
  end(id: string, at: Date): Promise<void>;
  /** Ends every open session of the user (UC-22 A2.6). */
  endAllForUser(userId: string, at: Date): Promise<void>;
}
