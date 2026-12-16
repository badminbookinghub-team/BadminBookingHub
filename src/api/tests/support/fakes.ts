/** In-memory test doubles for the platform ports (tests only). */
import { Booking } from '../../src/domain/booking.js';
import { BookingPolicy } from '../../src/domain/booking-policy.js';
import { Court } from '../../src/domain/court.js';
import type { Email } from '../../src/domain/email.js';
import { RuleViolationError, SlotTakenError } from '../../src/domain/errors.js';
import { MSG } from '../../src/domain/messages.js';
import type { PriceList } from '../../src/domain/pricing.js';
import { Session } from '../../src/domain/session.js';
import type { TimeRange } from '../../src/domain/time-range.js';
import { UserAccount } from '../../src/domain/user-account.js';
import type { BookingRepository, ScheduledBooking } from '../../src/ports/booking-repository.js';
import type { Clock } from '../../src/ports/clock.js';
import type { CourtBooking, CourtBookingsQuery } from '../../src/ports/court-bookings-query.js';
import type { CourtRepository } from '../../src/ports/court-repository.js';
import type { HolidayRepository, PublicHoliday } from '../../src/ports/holiday-repository.js';
import type { IdGenerator } from '../../src/ports/id-generator.js';
import type { PasswordHasher } from '../../src/ports/password-hasher.js';
import type {
  AdminPolicyValues,
  SettingsRepository,
  StoredSettings,
} from '../../src/ports/settings-repository.js';
import type { PriceListRepository } from '../../src/ports/price-list-repository.js';
import type { SessionRepository } from '../../src/ports/session-repository.js';
import type { UnitOfWork } from '../../src/ports/unit-of-work.js';
import type { UserRepository } from '../../src/ports/user-repository.js';

export class FakeClock implements Clock {
  private t: number;

  constructor(iso: string) {
    this.t = Date.parse(iso);
  }

  now(): Date {
    return new Date(this.t);
  }

  set(iso: string): void {
    this.t = Date.parse(iso);
  }
}

export class SequenceIds implements IdGenerator {
  private n = 0;

  next(): string {
    this.n += 1;
    return `00000000-0000-4000-8000-${String(this.n).padStart(12, '0')}`;
  }
}

/** Reversible "hash" so tests can tell hashed from plain values without bcrypt cost. */
export class PlainHasher implements PasswordHasher {
  verifyCalls = 0;

  hash(plain: string): Promise<string> {
    return Promise.resolve(`hashed:${plain}`);
  }

  verify(plain: string, hash: string): Promise<boolean> {
    this.verifyCalls += 1;
    return Promise.resolve(hash === `hashed:${plain}`);
  }
}

export class DirectUnitOfWork implements UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

export class MemoryUsers implements UserRepository {
  readonly accounts = new Map<string, UserAccount>();
  readonly failures = new Map<string, Date[]>();

  add(account: UserAccount): void {
    this.accounts.set(account.id, account);
  }

  findById(id: string): Promise<UserAccount | null> {
    const a = this.accounts.get(id);
    return Promise.resolve(a === undefined ? null : UserAccount.reconstitute(a.toSnapshot()));
  }

  findByEmailForLogin(email: Email, since: Date): Promise<UserAccount | null> {
    for (const a of this.accounts.values()) {
      const s = a.toSnapshot();
      if (s.email === email.value && s.deletedAt === null) {
        const failedLogins = (this.failures.get(s.id) ?? []).filter((t) => t >= since);
        return Promise.resolve(UserAccount.reconstitute({ ...s, failedLogins }));
      }
    }
    return Promise.resolve(null);
  }

  emailExists(email: Email): Promise<boolean> {
    return Promise.resolve(
      [...this.accounts.values()].some((a) => a.toSnapshot().email === email.value),
    );
  }

  insert(account: UserAccount): Promise<void> {
    const email = account.toSnapshot().email;
    if ([...this.accounts.values()].some((a) => a.toSnapshot().email === email)) {
      throw RuleViolationError.single('EMAIL_TAKEN', MSG.emailTaken, 'email');
    }
    this.add(account);
    return Promise.resolve();
  }

  findByIdForUpdate(id: string): Promise<UserAccount | null> {
    return this.findById(id);
  }

  listActive(): Promise<UserAccount[]> {
    return Promise.resolve(
      [...this.accounts.values()]
        .filter((a) => !a.isDeleted())
        .sort((a, b) => (a.toSnapshot().email ?? '').localeCompare(b.toSnapshot().email ?? ''))
        .map((a) => UserAccount.reconstitute(a.toSnapshot())),
    );
  }

  listDeletionRequests(): Promise<UserAccount[]> {
    return Promise.resolve(
      [...this.accounts.values()]
        .filter((a) => !a.isDeleted() && a.getDeletionRequestedAt() !== null)
        .sort(
          (a, b) =>
            (a.getDeletionRequestedAt()?.getTime() ?? 0) -
            (b.getDeletionRequestedAt()?.getTime() ?? 0),
        )
        .map((a) => UserAccount.reconstitute(a.toSnapshot())),
    );
  }

  lockAndCountAdmins(): Promise<number> {
    return Promise.resolve(
      [...this.accounts.values()].filter((a) => !a.isDeleted() && a.getRole() === 'ADMIN').length,
    );
  }

  save(account: UserAccount): Promise<void> {
    this.accounts.set(account.id, UserAccount.reconstitute(account.toSnapshot()));
    return Promise.resolve();
  }

  recordLoginFailure(userId: string, at: Date, lockedUntil: Date | null): Promise<void> {
    this.failures.set(userId, [...(this.failures.get(userId) ?? []), at]);
    this.setLock(userId, lockedUntil);
    return Promise.resolve();
  }

  clearLoginFailures(userId: string): Promise<void> {
    this.failures.delete(userId);
    this.setLock(userId, null);
    return Promise.resolve();
  }

  private setLock(userId: string, lockedUntil: Date | null): void {
    const a = this.accounts.get(userId);
    if (a !== undefined) {
      this.accounts.set(userId, UserAccount.reconstitute({ ...a.toSnapshot(), lockedUntil }));
    }
  }
}

export class MemorySessions implements SessionRepository {
  readonly sessions = new Map<string, Session>();

  insert(session: Session): Promise<void> {
    this.sessions.set(session.id, session);
    return Promise.resolve();
  }

  findById(id: string): Promise<Session | null> {
    const s = this.sessions.get(id);
    return Promise.resolve(
      s === undefined
        ? null
        : Session.reconstitute({
            id: s.id,
            userId: s.userId,
            createdAt: s.createdAt,
            endedAt: s.getEndedAt(),
          }),
    );
  }

  end(id: string, at: Date): Promise<void> {
    this.sessions.get(id)?.end(at);
    return Promise.resolve();
  }

  endAllForUser(userId: string, at: Date): Promise<void> {
    for (const s of this.sessions.values()) {
      if (s.userId === userId && s.getEndedAt() === null) s.end(at);
    }
    return Promise.resolve();
  }
}

export class MemorySettings implements SettingsRepository {
  stored: StoredSettings = { policy: BookingPolicy.DEFAULT, updatedAt: new Date(0) };
  saves = 0;

  load(): Promise<StoredSettings> {
    return Promise.resolve(this.stored);
  }

  saveAdminValues(values: AdminPolicyValues, now: Date): Promise<StoredSettings> {
    this.saves += 1;
    this.stored = { policy: this.stored.policy.with(values), updatedAt: now };
    return Promise.resolve(this.stored);
  }
}

export class MemoryCourts implements CourtRepository {
  readonly courts = new Map<string, Court>();

  private copy(c: Court): Court {
    return Court.reconstitute(c.toSnapshot());
  }

  findById(id: string): Promise<Court | null> {
    const c = this.courts.get(id);
    return Promise.resolve(c === undefined ? null : this.copy(c));
  }

  findByIdForUpdate(id: string): Promise<Court | null> {
    return this.findById(id);
  }

  listAll(): Promise<Court[]> {
    return Promise.resolve(
      [...this.courts.values()]
        .map((c) => this.copy(c))
        .sort((a, b) => a.getDetails().name.localeCompare(b.getDetails().name)),
    );
  }

  async listActive(): Promise<Court[]> {
    return (await this.listAll()).filter((c) => c.isBookable());
  }

  insert(court: Court): Promise<void> {
    if ([...this.courts.values()].some((c) => c.getDetails().name === court.getDetails().name)) {
      throw RuleViolationError.single('COURT_NAME_TAKEN', MSG.courtNameTaken, 'name');
    }
    this.courts.set(court.id, this.copy(court));
    return Promise.resolve();
  }

  save(court: Court): Promise<void> {
    this.courts.set(court.id, this.copy(court));
    return Promise.resolve();
  }
}

export class MemoryCourtBookings implements CourtBookingsQuery {
  readonly bookings: (CourtBooking & { courtId: string })[] = [];

  activeNotEnded(courtId: string, now: Date): Promise<CourtBooking[]> {
    return Promise.resolve(this.bookings.filter((b) => b.courtId === courtId && b.end > now));
  }

  activeStartingFrom(courtId: string, from: Date): Promise<CourtBooking[]> {
    return Promise.resolve(this.bookings.filter((b) => b.courtId === courtId && b.start >= from));
  }
}

export class MemoryPriceLists implements PriceListRepository {
  readonly lists = new Map<string, PriceList>();

  find(courtId: string): Promise<PriceList | null> {
    return Promise.resolve(this.lists.get(courtId) ?? null);
  }

  findMany(courtIds: readonly string[]): Promise<Map<string, PriceList>> {
    const found = new Map<string, PriceList>();
    for (const id of courtIds) {
      const list = this.lists.get(id);
      if (list !== undefined) found.set(id, list);
    }
    return Promise.resolve(found);
  }

  insert(priceList: PriceList): Promise<void> {
    this.lists.set(priceList.courtId, priceList);
    return Promise.resolve();
  }

  save(priceList: PriceList): Promise<void> {
    return this.insert(priceList);
  }
}

export class MemoryHolidays implements HolidayRepository {
  readonly holidays = new Map<string, string | null>();

  list(): Promise<PublicHoliday[]> {
    return Promise.resolve(
      [...this.holidays.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, name]) => ({ date, name })),
    );
  }

  datesBetween(from: string, to: string): Promise<Set<string>> {
    return Promise.resolve(new Set([...this.holidays.keys()].filter((d) => d >= from && d <= to)));
  }

  add(holiday: PublicHoliday): Promise<void> {
    if (this.holidays.has(holiday.date)) {
      throw RuleViolationError.single('HOLIDAY_DUPLICATE', MSG.holidayDuplicate, 'date');
    }
    this.holidays.set(holiday.date, holiday.name);
    return Promise.resolve();
  }

  remove(date: string): Promise<boolean> {
    return Promise.resolve(this.holidays.delete(date));
  }
}

export class MemoryBookings implements BookingRepository {
  readonly bookings: Booking[] = [];
  readonly locked: string[] = [];
  /** Account contact of Players, keyed by player id (UC-12). */
  readonly contacts = new Map<string, { name: string; phone: string }>();

  insert(booking: Booking): Promise<void> {
    const s = booking.toSnapshot();
    const clash = this.bookings.some((b) => {
      const o = b.toSnapshot();
      return o.courtId === s.courtId && b.isActive() && o.range.overlaps(s.range);
    });
    if (clash) throw new SlotTakenError();
    this.bookings.push(booking);
    return Promise.resolve();
  }

  findById(bookingId: string): Promise<Booking | null> {
    const b = this.bookings.find((x) => x.id === bookingId);
    return Promise.resolve(b === undefined ? null : Booking.reconstitute(b.toSnapshot()));
  }

  findByIdForUpdate(bookingId: string): Promise<Booking | null> {
    this.locked.push(bookingId);
    return this.findById(bookingId);
  }

  listByPlayer(playerId: string): Promise<Booking[]> {
    return Promise.resolve(
      this.bookings
        .filter((b) => b.playerId === playerId)
        .map((b) => Booking.reconstitute(b.toSnapshot())),
    );
  }

  saveCancellation(booking: Booking): Promise<void> {
    const i = this.bookings.findIndex((b) => b.id === booking.id);
    if (i >= 0) this.bookings[i] = Booking.reconstitute(booking.toSnapshot());
    return Promise.resolve();
  }

  saveStatus(booking: Booking): Promise<void> {
    return this.saveCancellation(booking);
  }

  listOverlapping(range: TimeRange): Promise<ScheduledBooking[]> {
    return Promise.resolve(
      this.bookings
        .filter((b) => b.range.overlaps(range))
        .sort((a, b) => a.range.start.getTime() - b.range.start.getTime())
        .map((b) => {
          const contact = b.playerId === null ? undefined : this.contacts.get(b.playerId);
          return {
            booking: Booking.reconstitute(b.toSnapshot()),
            customerName: b.walkInCustomer?.fullName ?? contact?.name ?? null,
            customerPhone: b.walkInCustomer?.phone.value ?? contact?.phone ?? null,
          };
        }),
    );
  }

  listDueForCompletionForUpdate(now: Date): Promise<Booking[]> {
    return Promise.resolve(
      this.bookings
        .filter((b) => b.getStatus() === 'CHECKED_IN' && b.range.end <= now)
        .map((b) => Booking.reconstitute(b.toSnapshot())),
    );
  }

  countActiveOfPlayer(playerId: string): Promise<number> {
    return Promise.resolve(
      this.bookings.filter((b) => b.playerId === playerId && b.isActive()).length,
    );
  }

  lockPlayer(playerId: string): Promise<void> {
    this.locked.push(playerId);
    return Promise.resolve();
  }

  upcomingOnlineMinutes(playerId: string, now: Date): Promise<number> {
    return Promise.resolve(
      this.bookings
        .map((b) => b.toSnapshot())
        .filter(
          (s) =>
            s.playerId === playerId &&
            s.channel === 'ONLINE' &&
            s.status === 'BOOKED' &&
            s.range.start > now,
        )
        .reduce((sum, s) => sum + s.range.durationMinutes(), 0),
    );
  }

  isFree(courtId: string, range: TimeRange): Promise<boolean> {
    return Promise.resolve(
      !this.bookings.some(
        (b) =>
          b.toSnapshot().courtId === courtId &&
          b.isActive() &&
          b.toSnapshot().range.overlaps(range),
      ),
    );
  }
}
