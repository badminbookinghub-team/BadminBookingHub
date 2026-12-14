import {
  Court,
  parseOpeningHours,
  type CourtDataInput,
  type CourtStatus,
} from '../../domain/court.js';
import { NotFoundError } from '../../domain/errors.js';
import { PriceList } from '../../domain/pricing.js';
import { formatLocalTime, localDateOf, startOfLocalDay } from '../../domain/time.js';
import { TimeRange } from '../../domain/time-range.js';
import type { BookingStatus } from '../../domain/types.js';
import type { Clock } from '../../ports/clock.js';
import type { CourtBooking, CourtBookingsQuery } from '../../ports/court-bookings-query.js';
import type { CourtRepository } from '../../ports/court-repository.js';
import type { IdGenerator } from '../../ports/id-generator.js';
import type { PriceListRepository } from '../../ports/price-list-repository.js';
import type { UnitOfWork } from '../../ports/unit-of-work.js';

/** Public catalog entry (UC-04, FR-05). */
export interface CatalogCourt {
  readonly id: string;
  readonly name: string;
  readonly location: string;
  readonly capacity: number;
  readonly surfaceType: string;
  readonly openTime: string;
  readonly closeTime: string;
}

/** Catalog entry with the current hourly rates in VND (UC-04 step 3c). */
export interface CatalogCourtWithRates extends CatalogCourt {
  readonly rates: { readonly normal: number; readonly peak: number; readonly weekend: number };
}

/** Admin list entry (SCR-10 row 4). */
export interface AdminCourt extends CatalogCourt {
  readonly status: CourtStatus;
}

/** A booking as listed to the Admin: date, times, customer and status (UC-19 A2.1). */
export interface CourtBookingView {
  readonly bookingId: string;
  readonly date: string;
  readonly startTime: string;
  readonly endTime: string;
  readonly customerName: string | null;
  readonly status: BookingStatus;
}

export type DeactivationResult =
  | { readonly deactivated: true; readonly court: AdminCourt }
  | { readonly deactivated: false; readonly blockingBookings: readonly CourtBookingView[] };

const adminView = (court: Court): AdminCourt => {
  const hours = court.getOpeningHours();
  return {
    id: court.id,
    ...court.getDetails(),
    openTime: hours.open.toString(),
    closeTime: hours.close.toString(),
    status: court.getStatus(),
  };
};

const catalogView = (court: Court): CatalogCourt => {
  const { status: _status, ...rest } = adminView(court);
  return rest;
};

const bookingView = (b: CourtBooking): CourtBookingView => ({
  bookingId: b.bookingId,
  date: localDateOf(b.start),
  startTime: formatLocalTime(b.start),
  endTime: formatLocalTime(b.end),
  customerName: b.customerName,
  status: b.status,
});

/** Court catalog and court management (PA3 CourtService; UC-04, UC-17 – UC-19). */
export class CourtService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly courts: CourtRepository,
    private readonly bookings: CourtBookingsQuery,
    private readonly priceLists: PriceListRepository,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  /** UC-04: Active courts only, with the latest saved data and rates; E1 → no partial catalog. */
  async catalog(): Promise<CatalogCourtWithRates[]> {
    const active = await this.courts.listActive();
    const prices = await this.priceLists.findMany(active.map((c) => c.id));
    return active.map((court) => {
      const priceList = prices.get(court.id);
      if (priceList === undefined) {
        throw new Error(`No price list for court ${court.id}`);
      }
      return {
        ...catalogView(court),
        rates: {
          normal: priceList.rateOf('NORMAL').vnd,
          peak: priceList.rateOf('PEAK').vnd,
          weekend: priceList.rateOf('WEEKEND').vnd,
        },
      };
    });
  }

  async listAll(): Promise<AdminCourt[]> {
    return (await this.courts.listAll()).map(adminView);
  }

  /** UC-17 main flow: Active, default hours and default rates, in one transaction. */
  async create(input: CourtDataInput): Promise<AdminCourt> {
    const court = Court.create(this.ids.next(), input);
    return this.uow.run(async () => {
      const now = this.clock.now();
      await this.courts.insert(court, now);
      await this.priceLists.insert(PriceList.defaultFor(court.id), now);
      return adminView(court);
    });
  }

  /** UC-17 A1: fields that are not given keep their current values (D-22). */
  async update(id: string, changes: Partial<CourtDataInput>): Promise<AdminCourt> {
    return this.uow.run(async () => {
      const court = await this.mustFindForUpdate(id);
      const current = court.getDetails();
      court.updateDetails({
        name: changes.name === undefined ? current.name : changes.name,
        location: changes.location === undefined ? current.location : changes.location,
        capacity: changes.capacity === undefined ? current.capacity : changes.capacity,
        surfaceType: changes.surfaceType === undefined ? current.surfaceType : changes.surfaceType,
      });
      await this.courts.save(court, this.clock.now());
      return adminView(court);
    });
  }

  /** UC-18 steps 5 – 6: active bookings from today onward that fall outside the proposed hours. */
  async openingHoursImpact(
    id: string,
    openTime: unknown,
    closeTime: unknown,
  ): Promise<CourtBookingView[]> {
    const hours = parseOpeningHours(openTime, closeTime);
    await this.mustFind(id);
    return this.outsideHours(id, hours);
  }

  /** UC-18 step 8: saves the hours; the listed bookings are kept unchanged (BR-13, FR-20). */
  async changeOpeningHours(
    id: string,
    openTime: unknown,
    closeTime: unknown,
  ): Promise<{ court: AdminCourt; keptBookings: CourtBookingView[] }> {
    const hours = parseOpeningHours(openTime, closeTime);
    return this.uow.run(async () => {
      const court = await this.mustFindForUpdate(id);
      court.changeOpeningHours(hours);
      await this.courts.save(court, this.clock.now());
      return { court: adminView(court), keptBookings: await this.outsideHours(id, hours) };
    });
  }

  /** UC-19 A1 (DT-5 R1). */
  async activate(id: string): Promise<AdminCourt> {
    return this.uow.run(async () => {
      const court = await this.mustFindForUpdate(id);
      if (court.getStatus() !== 'ACTIVE') {
        court.activate();
        await this.courts.save(court, this.clock.now());
      }
      return adminView(court);
    });
  }

  /** UC-19 (DT-5 R2/R3): the court row lock makes the check and the change atomic (D-22). */
  async deactivate(id: string): Promise<DeactivationResult> {
    return this.uow.run(async (): Promise<DeactivationResult> => {
      const court = await this.mustFindForUpdate(id);
      const blocking = await this.bookings.activeNotEnded(id, this.clock.now());
      if (blocking.length > 0) {
        return { deactivated: false, blockingBookings: blocking.map(bookingView) };
      }
      if (court.getStatus() !== 'INACTIVE') {
        court.deactivate(0);
        await this.courts.save(court, this.clock.now());
      }
      return { deactivated: true, court: adminView(court) };
    });
  }

  private async outsideHours(
    id: string,
    hours: ReturnType<typeof parseOpeningHours>,
  ): Promise<CourtBookingView[]> {
    const today = startOfLocalDay(localDateOf(this.clock.now()));
    const bookings = await this.bookings.activeStartingFrom(id, today);
    return bookings.filter((b) => !hours.contains(new TimeRange(b.start, b.end))).map(bookingView);
  }

  private async mustFind(id: string): Promise<Court> {
    const court = await this.courts.findById(id);
    if (court === null) throw new NotFoundError();
    return court;
  }

  private async mustFindForUpdate(id: string): Promise<Court> {
    const court = await this.courts.findByIdForUpdate(id);
    if (court === null) throw new NotFoundError();
    return court;
  }
}
