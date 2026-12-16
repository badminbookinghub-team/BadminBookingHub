import { formatDate, weekdayOf } from './format';
import { vi } from './vi';

/** "2026-12-15" → "Thứ Ba, 15/12/2026": the date line of the Penpot screens (SCR-05, SCR-06, SCR-08). */
export const longDate = (isoDate: string): string =>
  `${vi.calendar.weekdaysLong[weekdayOf(isoDate)] ?? ''}, ${formatDate(isoDate)}`;
