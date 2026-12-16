import { NotFoundError, RuleViolationError } from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import type { Money } from '../../domain/money.js';
import {
  calculatePrice,
  priceBreakdown,
  PriceList,
  validateRates,
  type PriceLine,
  type RatesInput,
} from '../../domain/pricing.js';
import { isLocalDate, localDateOf } from '../../domain/time.js';
import type { TimeRange } from '../../domain/time-range.js';
import type { Clock } from '../../ports/clock.js';
import type { CourtRepository } from '../../ports/court-repository.js';
import type { HolidayRepository, PublicHoliday } from '../../ports/holiday-repository.js';
import type { PriceListRepository } from '../../ports/price-list-repository.js';
import type { SettingsService } from '../settings/settings-service.js';

export interface PriceListView {
  readonly courtId: string;
  readonly normal: number;
  readonly peak: number;
  readonly weekend: number;
  /** Reference only (UC-20 step 2). */
  readonly peakStart: string;
  readonly peakEnd: string;
}

/** Price calculation, price lists and public holidays (PA3 PricingService; UC-07, UC-20, UC-21). */
export class PricingService {
  constructor(
    private readonly priceLists: PriceListRepository,
    private readonly holidayRepo: HolidayRepository,
    private readonly courts: CourtRepository,
    private readonly settings: SettingsService,
    private readonly clock: Clock,
  ) {}

  /** UC-07: the price of a booking from the court's current rates (BR-17); E1 → no price. */
  async quote(courtId: string, range: TimeRange): Promise<Money> {
    const { priceList, holidays, policy } = await this.inputs(courtId, range);
    return calculatePrice(range, priceList, holidays, policy);
  }

  /** UC-07 with the grouped breakdown shown before confirmation (FR-08, SCR-05 row 3). */
  async quoteDetailed(
    courtId: string,
    range: TimeRange,
  ): Promise<{ total: Money; lines: PriceLine[] }> {
    const { priceList, holidays, policy } = await this.inputs(courtId, range);
    const lines = priceBreakdown(range, priceList, holidays, policy);
    return { total: calculatePrice(range, priceList, holidays, policy), lines };
  }

  private async inputs(courtId: string, range: TimeRange) {
    const priceList = await this.priceLists.find(courtId);
    if (priceList === null) {
      throw new Error(`No price list for court ${courtId}`);
    }
    const holidays = await this.holidayRepo.datesBetween(
      localDateOf(range.start),
      localDateOf(new Date(range.end.getTime() - 1)),
    );
    return { priceList, holidays, policy: await this.settings.currentPolicy() };
  }

  async priceListView(courtId: string): Promise<PriceListView> {
    const priceList = await this.priceLists.find(courtId);
    if (priceList === null) throw new NotFoundError();
    return this.view(priceList);
  }

  /** UC-20: all three rates are validated together; existing bookings keep their price (BR-18). */
  async updatePriceList(courtId: string, input: RatesInput): Promise<PriceListView> {
    const rates = validateRates(input);
    if ((await this.courts.findById(courtId)) === null) throw new NotFoundError();
    const priceList = new PriceList(courtId, rates);
    await this.priceLists.save(priceList, this.clock.now());
    return this.view(priceList);
  }

  async holidays(): Promise<PublicHoliday[]> {
    return this.holidayRepo.list();
  }

  /** UC-21 main flow: a valid, new date; the name is optional. */
  async addHoliday(date: unknown, name: unknown): Promise<PublicHoliday> {
    if (typeof date !== 'string' || !isLocalDate(date)) {
      throw RuleViolationError.single('HOLIDAY_DATE_INVALID', MSG.holidayDateInvalid, 'date');
    }
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (Array.from(trimmed).length > 120) {
      throw RuleViolationError.single('HOLIDAY_NAME_TOO_LONG', MSG.holidayNameTooLong, 'name');
    }
    const holiday: PublicHoliday = { date, name: trimmed === '' ? null : trimmed };
    await this.holidayRepo.add(holiday, this.clock.now());
    return holiday;
  }

  /** UC-21 A1. */
  async removeHoliday(date: string): Promise<void> {
    if (!isLocalDate(date) || !(await this.holidayRepo.remove(date))) {
      throw new NotFoundError();
    }
  }

  private async view(priceList: PriceList): Promise<PriceListView> {
    const policy = await this.settings.currentPolicy();
    return {
      courtId: priceList.courtId,
      normal: priceList.rateOf('NORMAL').vnd,
      peak: priceList.rateOf('PEAK').vnd,
      weekend: priceList.rateOf('WEEKEND').vnd,
      peakStart: policy.peakStart.toString(),
      peakEnd: policy.peakEnd.toString(),
    };
  }
}
