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
