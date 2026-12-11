import type { PublicPolicy } from '../../api/player';

const VENUE_OFFSET_MS = 7 * 3_600_000; // Asia/Ho_Chi_Minh, UTC+7, no DST (BR-36)

/** The venue clock from the server's `now`, kept running with the browser clock (D-30). */
export function venueClock(policy: PublicPolicy): () => { date: string; minutes: number } {
  const skew = Date.parse(policy.now) - Date.now();
  return () => {
    const local = new Date(Date.now() + skew + VENUE_OFFSET_MS);
    return {
      date: local.toISOString().slice(0, 10),
      minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
    };
  };
}
