/** BR-36 display conventions: DD/MM/YYYY, 24-hour time, whole VND (D-29). */

/** "2026-11-02" → "02/11/2026". */
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return `${d ?? ''}/${m ?? ''}/${y ?? ''}`;
}

/** 80000 → "80.000 VND". */
export function formatVnd(amount: number): string {
  const grouped = Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${grouped} VND`;
}

/** Minutes → "1 giờ 30 phút". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${String(m)} phút`;
  return m === 0 ? `${String(h)} giờ` : `${String(h)} giờ ${String(m)} phút`;
}

/** "18:30" → 1110. Venue-time strings from the API, so the browser time zone never matters. */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
}

/** 1110 → "18:30"; 1440 → "24:00". */
export function fromMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** "2026-11-02" + 7 → "2026-11-09" (calendar arithmetic in UTC, no DST effects). */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay();
}

/** Monday of the week that contains the date. */
export function mondayOf(isoDate: string): string {
  return addDays(isoDate, -((weekdayOf(isoDate) + 6) % 7));
}
