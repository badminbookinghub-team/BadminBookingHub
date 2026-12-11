import { Router } from 'express';
import type { AuthService } from '../../application/accounts/auth-service.js';
import type { BookingQueryService } from '../../application/booking/booking-query-service.js';
import type { BookingService } from '../../application/booking/booking-service.js';
import { authOf, requireAuth, requireRole } from './auth-middleware.js';

/** UC-10 My Bookings and UC-11 online cancellation (PA3 PlayerController). Players only (D-26). */
export function myBookingsRouter(
  auth: AuthService,
  queries: BookingQueryService,
  bookings: BookingService,
): Router {
  const router = Router();
  router.use('/me/bookings', requireAuth(auth), requireRole('PLAYER'));

  router.get('/me/bookings', async (_req, res) => {
    res.json(await queries.listMine(authOf(res).userId));
  });

  router.get('/me/bookings/:id', async (req, res) => {
    res.json({ booking: await queries.getMine(authOf(res).userId, req.params.id) });
  });

  router.post('/me/bookings/:id/cancel', async (req, res) => {
    res.json({ booking: await bookings.cancelByPlayer(authOf(res).userId, req.params.id) });
  });

  return router;
}
