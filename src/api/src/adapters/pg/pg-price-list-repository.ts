import { Money } from '../../domain/money.js';
import { PRICE_BANDS, PriceList, type PriceBand } from '../../domain/pricing.js';
import type { PriceListRepository } from '../../ports/price-list-repository.js';
import type { PgUnitOfWork } from './pg-unit-of-work.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Row {
  court_id: string;
  price_band: PriceBand;
  hourly_rate_vnd: number;
}

function group(rows: readonly Row[]): Map<string, PriceList> {
  const byCourt = new Map<string, Partial<Record<PriceBand, Money>>>();
  for (const r of rows) {
    const rates = byCourt.get(r.court_id) ?? {};
    rates[r.price_band] = Money.of(r.hourly_rate_vnd);
    byCourt.set(r.court_id, rates);
  }
  const result = new Map<string, PriceList>();
  for (const [courtId, rates] of byCourt) {
    const { NORMAL, PEAK, WEEKEND } = rates;
    // A court with an incomplete price list has no price list (UC-07 E1).
    if (NORMAL !== undefined && PEAK !== undefined && WEEKEND !== undefined) {
      result.set(courtId, new PriceList(courtId, { NORMAL, PEAK, WEEKEND }));
    }
  }
  return result;
}

/** PostgreSQL implementation of PriceListRepository. */
export class PgPriceListRepository implements PriceListRepository {
  constructor(private readonly uow: PgUnitOfWork) {}

  async find(courtId: string): Promise<PriceList | null> {
    if (!UUID.test(courtId)) return null;
    return (await this.findMany([courtId])).get(courtId) ?? null;
  }

  async findMany(courtIds: readonly string[]): Promise<Map<string, PriceList>> {
    const ids = courtIds.filter((id) => UUID.test(id));
    if (ids.length === 0) return new Map();
    const { rows } = await this.uow
      .db()
      .query<Row>(
        'SELECT court_id, price_band, hourly_rate_vnd FROM price_lists WHERE court_id = ANY($1::uuid[])',
        [ids],
      );
    return group(rows);
  }

  async insert(priceList: PriceList, now: Date): Promise<void> {
    for (const band of PRICE_BANDS) {
      await this.uow
        .db()
        .query(
          'INSERT INTO price_lists (court_id, price_band, hourly_rate_vnd, updated_at) VALUES ($1, $2, $3, $4)',
          [priceList.courtId, band, priceList.rateOf(band).vnd, now],
        );
    }
  }

  async save(priceList: PriceList, now: Date): Promise<void> {
    for (const band of PRICE_BANDS) {
      await this.uow.db().query(
        `INSERT INTO price_lists (court_id, price_band, hourly_rate_vnd, updated_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (court_id, price_band) DO UPDATE SET hourly_rate_vnd = EXCLUDED.hourly_rate_vnd,
                                                          updated_at = EXCLUDED.updated_at`,
        [priceList.courtId, band, priceList.rateOf(band).vnd, now],
      );
    }
  }
}
