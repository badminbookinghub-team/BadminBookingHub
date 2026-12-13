/** Spec 08 S08-1 … S08-8 at the service level (AC-04.1, AC-04.2, TC-F04-01). */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  AvailabilityService,
  type SlotView,
} from '../../../src/application/availability/availability-service.js';
import { Court, parseOpeningHours } from '../../../src/domain/court.js';
import { RuleViolationError } from '../../../src/domain/errors.js';
import type { Occupancy, OccupancyQuery } from '../../../src/ports/occupancy-query.js';
import { MemoryCourts } from '../../support/fakes.js';

class MemoryOccupancy implements OccupancyQuery {
  readonly items: Occupancy[] = [];
  between(from: Date, to: Date): Promise<Occupancy[]> {
    return Promise.resolve(this.items.filter((o) => o.start < to && from < o.end));
  }
}

const at = (local: string): Date => new Date(`${local}+07:00`);
const statusAt = (slots: readonly SlotView[], start: string) =>
  slots.find((s) => s.start === start)?.status;

let courts: MemoryCourts;
let occupancy: MemoryOccupancy;
let service: AvailabilityService;

const addCourt = async (
  id: string,
  name: string,
  open = '05:00',
  close = '23:00',
  active = true,
) => {
  const court = Court.create(id, { name, location: 'Khu A', capacity: 4, surfaceType: 'Thảm PVC' });
  court.changeOpeningHours(parseOpeningHours(open, close));
  if (!active) court.deactivate(0);
  await courts.insert(court);
};

beforeEach(async () => {
  courts = new MemoryCourts();
  occupancy = new MemoryOccupancy();
  service = new AvailabilityService(courts, occupancy);
  await addCourt('A', 'Sân 01', '06:00', '22:00');
  await addCourt('B', 'Sân 02');
  await addCourt('C', 'Sân 03', '05:00', '23:00', false);
  occupancy.items.push({
    courtId: 'A',
    start: at('2026-11-05T18:00'),
    end: at('2026-11-05T19:00'),
  });
});

describe('AvailabilityService.forDate', () => {
  it('S08-1 AC-04.1: Closed outside Court A hours, Booked 18:00 – 19:00, Court B 36 Available', async () => {
    const view = await service.forDate('2026-11-05');
    expect(view.date).toBe('2026-11-05');
    expect(view.courts.map((c) => c.name)).toEqual(['Sân 01', 'Sân 02']);
    const [a, b] = view.courts;
    expect(a?.slots).toHaveLength(36);
    expect(a?.slots[0]).toEqual({ start: '05:00', end: '05:30', status: 'CLOSED' });
    for (const t of ['05:00', '05:30', '22:00', '22:30'])
      expect(statusAt(a?.slots ?? [], t)).toBe('CLOSED');
    for (const t of ['18:00', '18:30']) expect(statusAt(a?.slots ?? [], t)).toBe('BOOKED');
    for (const t of ['06:00', '17:30', '19:00', '21:30'])
      expect(statusAt(a?.slots ?? [], t)).toBe('AVAILABLE');
    expect(a?.slots.filter((s) => s.status === 'AVAILABLE')).toHaveLength(36 - 4 - 2);
    expect(b?.slots).toHaveLength(36);
    expect(b?.slots.every((s) => s.status === 'AVAILABLE')).toBe(true);
    expect(b?.slots.at(-1)).toEqual({ start: '22:30', end: '23:00', status: 'AVAILABLE' });
  });

  it('S08-2 another date has no Booked slots', async () => {
    const view = await service.forDate('2026-11-06');
    expect(view.courts[0]?.slots.some((s) => s.status === 'BOOKED')).toBe(false);
  });

  it('S08-3 / S08-6 no active court → empty calendar', async () => {
    const empty = new AvailabilityService(new MemoryCourts(), occupancy);
    expect(await empty.forDate('2026-11-05')).toEqual({ date: '2026-11-05', courts: [] });
  });

  it.each(['2026-02-30', '05/11/2026', undefined, 20261105])(
    'S08-6 rejects date %j',
    async (date) => {
      await expect(service.forDate(date)).rejects.toBeInstanceOf(RuleViolationError);
    },
  );

  it('S08-8 hours off the 30-minute grid: partly-open slots are Closed; span covers every court', async () => {
    await addCourt('D', 'Sân 04', '04:45', '23:15');
    const view = await service.forDate('2026-11-05');
    const d = view.courts.find((c) => c.name === 'Sân 04');
    expect(d?.slots[0]).toEqual({ start: '04:30', end: '05:00', status: 'CLOSED' });
    expect(statusAt(d?.slots ?? [], '05:00')).toBe('AVAILABLE');
    expect(d?.slots.at(-1)).toEqual({ start: '23:00', end: '23:30', status: 'CLOSED' });
    expect(view.courts.every((c) => c.slots.length === 38)).toBe(true);
  });

  it('a court open until midnight labels the last slot 24:00', async () => {
    await addCourt('E', 'Sân 05', '05:00', '23:59');
    const e = (await service.forDate('2026-11-05')).courts.find((c) => c.name === 'Sân 05');
    expect(e?.slots.at(-1)).toEqual({ start: '23:30', end: '24:00', status: 'CLOSED' });
  });
});
