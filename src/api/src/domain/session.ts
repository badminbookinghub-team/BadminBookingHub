/** NFR-16: a session expires 24 hours after login. */
export const SESSION_LIFETIME_MS = 24 * 60 * 60 * 1000;

/** Server-side login session (ADR-003). Expiry is derived, not stored (PA3 §5.3.2). */
export class Session {
  private constructor(
    readonly id: string,
    readonly userId: string,
    readonly createdAt: Date,
    private endedAt: Date | null,
  ) {}

  static start(id: string, userId: string, now: Date): Session {
    return new Session(id, userId, now, null);
  }

  static reconstitute(s: {
    id: string;
    userId: string;
    createdAt: Date;
    endedAt: Date | null;
  }): Session {
    return new Session(s.id, s.userId, s.createdAt, s.endedAt);
  }

  expiresAt(): Date {
    return new Date(this.createdAt.getTime() + SESSION_LIFETIME_MS);
  }

  /** Open and younger than 24 hours. */
  isValid(now: Date): boolean {
    return this.endedAt === null && now < this.expiresAt();
  }

  getEndedAt(): Date | null {
    return this.endedAt;
  }

  end(now: Date): void {
    if (this.endedAt === null) {
      this.endedAt = now;
    }
  }
}
