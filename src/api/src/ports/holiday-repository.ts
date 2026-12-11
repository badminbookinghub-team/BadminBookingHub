/** A public holiday charged at the Weekend rate (FR-23). */
export interface PublicHoliday {
  readonly date: string;
  readonly name: string | null;
}

/** Table public_holidays. */
export interface HolidayRepository {
  list(): Promise<PublicHoliday[]>;
  /** Holiday dates in [from, to] (venue dates, inclusive). */
  datesBetween(from: string, to: string): Promise<Set<string>>;
  /** A date already in the list is reported as the UC-21 A3 field violation. */
  add(holiday: PublicHoliday, now: Date): Promise<void>;
  /** Returns false when the date was not in the list. */
  remove(date: string): Promise<boolean>;
}
