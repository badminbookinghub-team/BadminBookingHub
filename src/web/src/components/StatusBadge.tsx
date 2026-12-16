import { vi } from '../i18n/vi';

export type BookingStatus = keyof typeof vi.status;

/** Booking status as a text badge, never colour alone (PA3 §6.3 row 1). */
export function StatusBadge({ status }: { readonly status: BookingStatus }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{vi.status[status]}</span>;
}
