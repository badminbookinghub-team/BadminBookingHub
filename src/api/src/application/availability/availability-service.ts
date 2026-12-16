import { RuleViolationError } from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import {
  addDays,
  addMinutes,
  atLocal,
  formatLocalTime,
  isLocalDate,
  startOfLocalDay,
} from '../../domain/time.js';
import { TimeRange } from '../../domain/time-range.js';
import type { CourtRepository } from '../../ports/court-repository.js';
import type { OccupancyQuery } from '../../ports/occupancy-query.js';

export type SlotStatus = 'AVAILABLE' | 'BOOKED' | 'CLOSED';

export interface SlotView {
  readonly start: string;
  readonly end: string;
  readonly status: SlotStatus;
}

export interface CourtAvailability {
  readonly id: string;
  readonly name: string;
  readonly openTime: string;
  readonly closeTime: string;
  readonly slots: readonly SlotView[];
}

export interface AvailabilityView {
  readonly date: string;
  readonly courts: readonly CourtAvailability[];
}

const SLOT_MINUTES = 30;

const hhmm = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** The 30-minute availability calendar of all active courts (PA3 AvailabilityService; UC-05). */
export class AvailabilityService {
  constructor(
    private readonly courts: CourtRepository,
    private readonly occupancy: OccupancyQuery,
  ) {}

  async forDate(date: unknown): Promise<AvailabilityView> {
    if (typeof date !== 'string' || !isLocalDate(date)) {
      throw RuleViolationError.single('DATE_INVALID', MSG.dateInvalid, 'date');
    }
    const active = await this.courts.listActive();
    if (active.length === 0) {
      return { date, courts: [] };
    }
    const occupied = await this.occupancy.between(
      startOfLocalDay(date),
      startOfLocalDay(addDays(date, 1)),
    );

    // D-24: one shared span over all active courts, widened to the 30-minute grid.
    const first = Math.min(...active.map((c) => c.getOpeningHours().open.minutes));
    const last = Math.max(...active.map((c) => c.getOpeningHours().close.minutes));
    const spanStart = Math.floor(first / SLOT_MINUTES) * SLOT_MINUTES;
    const spanEnd = Math.ceil(last / SLOT_MINUTES) * SLOT_MINUTES;
    const dayStart = atLocal(date, '00:00');

    return {
      date,
      courts: active.map((court) => {
        const hours = court.getOpeningHours();
        const mine = occupied
          .filter((o) => o.courtId === court.id)
          .map((o) => new TimeRange(o.start, o.end));
        const slots: SlotView[] = [];
        for (let m = spanStart; m < spanEnd; m += SLOT_MINUTES) {
          const slot = new TimeRange(
            addMinutes(dayStart, m),
            addMinutes(dayStart, m + SLOT_MINUTES),
          );
          const status: SlotStatus = !hours.contains(slot)
            ? 'CLOSED'
            : mine.some((r) => r.overlaps(slot))
              ? 'BOOKED'
              : 'AVAILABLE';
          slots.push({
            start: hhmm(m),
            end: m + SLOT_MINUTES === 1440 ? '24:00' : formatLocalTime(slot.end),
            status,
          });
        }
        return {
          id: court.id,
          name: court.getDetails().name,
          openTime: hours.open.toString(),
          closeTime: hours.close.toString(),
          slots,
        };
      }),
    };
  }
}
