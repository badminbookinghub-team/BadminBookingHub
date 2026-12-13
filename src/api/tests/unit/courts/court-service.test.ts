/** Spec 06 §2: CourtService against in-memory ports (DT-5, UC-17 – UC-19). */
import { beforeEach, describe, expect, it } from 'vitest';
import { CourtService } from '../../../src/application/courts/court-service.js';
import { NotFoundError, RuleViolationError } from '../../../src/domain/errors.js';
import {
  DirectUnitOfWork,
  FakeClock,
  MemoryCourtBookings,
  MemoryCourts,
  MemoryPriceLists,
  SequenceIds,
} from '../../support/fakes.js';

const NOW = '2026-11-02T03:00:00Z'; // Monday 10:00 venue time
const at = (local: string): Date => new Date(`${local}+07:00`);

let courts: MemoryCourts;
let bookings: MemoryCourtBookings;
let priceLists: MemoryPriceLists;
let service: CourtService;

beforeEach(() => {
  courts = new MemoryCourts();
  bookings = new MemoryCourtBookings();
  priceLists = new MemoryPriceLists();
  service = new CourtService(
    new DirectUnitOfWork(),
    courts,
    bookings,
    priceLists,
    new FakeClock(NOW),
    new SequenceIds(),
  );
});

const create = (name: string) =>
  service.create({ name, location: 'Khu A', capacity: 4, surfaceType: 'Thảm PVC' });

const book = (
  courtId: string,
  start: string,
  end: string,
  status: 'BOOKED' | 'CHECKED_IN' = 'BOOKED',
) => {
  bookings.bookings.push({
    courtId,
    bookingId: `b${String(bookings.bookings.length + 1)}`,
    start: at(start),
    end: at(end),
    customerName: 'Người Chơi Một',
    status,
  });
};

describe('CourtService', () => {
  it('creates Active courts and lists only active ones in the catalog (UC-04, UC-17)', async () => {
    const a = await create('Sân 01');
    const b = await create('Sân 02');
    expect(a).toMatchObject({ status: 'ACTIVE', openTime: '05:00', closeTime: '23:00' });
    await service.deactivate(b.id);
    expect((await service.catalog()).map((c) => c.name)).toEqual(['Sân 01']);
    expect(await service.catalog()).toEqual([
      {
        id: a.id,
        name: 'Sân 01',
        location: 'Khu A',
        capacity: 4,
        surfaceType: 'Thảm PVC',
        openTime: '05:00',
        closeTime: '23:00',
        rates: { normal: 80_000, peak: 120_000, weekend: 120_000 },
      },
    ]);
    expect((await service.listAll()).map((c) => c.status)).toEqual(['ACTIVE', 'INACTIVE']);
  });

  it('a court without a price list fails the whole catalog (UC-04 E1)', async () => {
    const a = await create('Sân 01');
    priceLists.lists.delete(a.id);
    await expect(service.catalog()).rejects.toThrow('No price list');
  });

  it('rejects a duplicate name', async () => {
    await create('Sân 01');
    await expect(create('Sân 01')).rejects.toBeInstanceOf(RuleViolationError);
  });

  it('update keeps fields that are not given (D-22)', async () => {
    const a = await create('Sân 01');
    expect(await service.update(a.id, { surfaceType: 'Gỗ thảm' })).toMatchObject({
      name: 'Sân 01',
      location: 'Khu A',
      capacity: 4,
      surfaceType: 'Gỗ thảm',
    });
    await expect(service.update(a.id, { capacity: 0 })).rejects.toBeInstanceOf(RuleViolationError);
  });

  it('opening hours: lists bookings from today outside the new hours and keeps them (UC-18)', async () => {
    const a = await create('Sân 01');
    book(a.id, '2026-11-12T21:00', '2026-11-12T22:00');
    book(a.id, '2026-11-12T10:00', '2026-11-12T11:00');
    book(a.id, '2026-11-01T22:00', '2026-11-01T23:00'); // yesterday: not listed
    const impact = await service.openingHoursImpact(a.id, '05:00', '21:00');
    expect(impact).toEqual([
      {
        bookingId: 'b1',
        date: '2026-11-12',
        startTime: '21:00',
        endTime: '22:00',
        customerName: 'Người Chơi Một',
        status: 'BOOKED',
      },
    ]);
    const saved = await service.changeOpeningHours(a.id, '05:00', '21:00');
    expect(saved.court.closeTime).toBe('21:00');
    expect(saved.keptBookings).toEqual(impact);
    await expect(service.changeOpeningHours(a.id, '21:00', '05:00')).rejects.toBeInstanceOf(
      RuleViolationError,
    );
  });

  it('DT-5 R3: refuses deactivation and lists the blocking bookings', async () => {
    const b = await create('Sân 02');
    book(b.id, '2026-11-02T09:30', '2026-11-02T10:30', 'CHECKED_IN');
    const result = await service.deactivate(b.id);
    expect(result).toEqual({
      deactivated: false,
      blockingBookings: [
        expect.objectContaining({ startTime: '09:30', endTime: '10:30', status: 'CHECKED_IN' }),
      ],
    });
    expect((await service.listAll())[0]?.status).toBe('ACTIVE');
  });

  it('DT-5 R2/R1: deactivates when nothing blocks (an end exactly now does not block), activates again', async () => {
    const c = await create('Sân 03');
    book(c.id, '2026-11-02T09:00', '2026-11-02T10:00', 'CHECKED_IN');
    const result = await service.deactivate(c.id);
    expect(result.deactivated).toBe(true);
    expect((await service.deactivate(c.id)).deactivated).toBe(true);
    expect((await service.activate(c.id)).status).toBe('ACTIVE');
    expect((await service.activate(c.id)).status).toBe('ACTIVE');
  });

  it('unknown court → NotFoundError', async () => {
    for (const run of [
      () => service.update('nope', {}),
      () => service.openingHoursImpact('nope', '05:00', '21:00'),
      () => service.changeOpeningHours('nope', '05:00', '21:00'),
      () => service.activate('nope'),
      () => service.deactivate('nope'),
    ]) {
      await expect(run()).rejects.toBeInstanceOf(NotFoundError);
    }
  });
});
