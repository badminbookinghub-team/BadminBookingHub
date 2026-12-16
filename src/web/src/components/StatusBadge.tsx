import { vi } from '../i18n/vi';
import { Icon, type IconName } from './Icon';

export type BookingStatus = keyof typeof vi.status;

/** The Penpot status chips (spec 22 §3): each status has its own icon as well as its word. */
const ICON: Readonly<Record<BookingStatus, IconName>> = {
  PENDING_PAYMENT: 'clock',
  BOOKED: 'calendar',
  CHECKED_IN: 'check',
  COMPLETED: 'checkCircle',
  CANCELLED: 'x',
  NO_SHOW: 'alert',
};

/** Booking status as a text badge, never colour alone (PA3 §6.3 row 1). */
export function StatusBadge({ status }: { readonly status: BookingStatus }) {
  return (
    <span className={`badge badge-${status.toLowerCase()}`}>
      <Icon name={ICON[status]} size={16} />
      {vi.status[status]}
    </span>
  );
}
