import { RuleViolationError } from '../../domain/errors.js';
import { MSG } from '../../domain/messages.js';
import type { HolidayRepository, PublicHoliday } from '../../ports/holiday-repository.js';
import type { PgUnitOfWork } from './pg-unit-of-work.js';

/** PostgreSQL implementation of HolidayRepository; dates travel as text to avoid time-zone shifts. */
export class PgHolidayRepository implements HolidayRepository {
  constructor(private readonly uow: PgUnitOfWork) {}

  async list(): Promise<PublicHoliday[]> {
    const { rows } = await this.uow
      .db()
      .query<PublicHoliday>(
        `SELECT to_char(holiday_date, 'YYYY-MM-DD') AS date, name FROM public_holidays ORDER BY holiday_date`,
      );
    return rows;
  }

  async datesBetween(from: string, to: string): Promise<Set<string>> {
    const { rows } = await this.uow.db().query<{ date: string }>(
      `SELECT to_char(holiday_date, 'YYYY-MM-DD') AS date FROM public_holidays
          WHERE holiday_date BETWEEN $1::date AND $2::date`,
      [from, to],
    );
    return new Set(rows.map((r) => r.date));
  }

  async add(holiday: PublicHoliday, now: Date): Promise<void> {
    const result = await this.uow.db().query(
      `INSERT INTO public_holidays (holiday_date, name, created_at) VALUES ($1::date, $2, $3)
         ON CONFLICT (holiday_date) DO NOTHING`,
      [holiday.date, holiday.name, now],
    );
    if ((result.rowCount ?? 0) === 0) {
      throw RuleViolationError.single('HOLIDAY_DUPLICATE', MSG.holidayDuplicate, 'date');
    }
  }

  async remove(date: string): Promise<boolean> {
    const result = await this.uow
      .db()
      .query('DELETE FROM public_holidays WHERE holiday_date = $1::date', [date]);
    return (result.rowCount ?? 0) > 0;
  }
}
