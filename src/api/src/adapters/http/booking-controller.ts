import { Router, type Request } from 'express';
import type { AuthService } from '../../application/accounts/auth-service.js';
import type { BookingRequestInput } from '../../application/booking/booking-request.js';
import type { BookingService } from '../../application/booking/booking-service.js';
import { authOf, requireAuth, requireRole } from './auth-middleware.js';
import { bodyOf } from './request-body.js';

const requestOf = (req: Request): BookingRequestInput => {
  const body = bodyOf(req.body);
  return {
    courtId: body.courtId,
    date: body.date,
    startTime: body.startTime,
    endTime: body.endTime,
  };
};

/** UC-06 online booking (PA3 BookingController). Players only (FR-06, D-25). */
export function bookingRouter(auth: AuthService, bookings: BookingService): Router {
  const router = Router();
  const playerOnly = [requireAuth(auth), requireRole('PLAYER')];

  router.post('/bookings/quote', ...playerOnly, async (req, res) => {
    res.json({ quote: await bookings.quote(authOf(res).userId, requestOf(req)) });
  });

  router.post('/bookings', ...playerOnly, async (req, res) => {
    const booking = await bookings.createOnline(
      authOf(res).userId,
      requestOf(req),
      bodyOf(req.body).expectedPriceVnd,
    );
    res.status(201).json({ booking });
  });

  return router;
}
