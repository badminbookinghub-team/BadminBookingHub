import type { PriceList } from '../domain/pricing.js';

/** Hourly rates per court and band (table price_lists). */
export interface PriceListRepository {
  find(courtId: string): Promise<PriceList | null>;
  /** Price lists of the given courts, keyed by court id. */
  findMany(courtIds: readonly string[]): Promise<Map<string, PriceList>>;
  /** Inserts the three rows of a new court (UC-17 step 7). */
  insert(priceList: PriceList, now: Date): Promise<void>;
  save(priceList: PriceList, now: Date): Promise<void>;
}
