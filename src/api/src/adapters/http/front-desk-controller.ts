import { Router, type Request } from 'express';
import type { AuthService } from '../../application/accounts/auth-service.js';
import type { BookingQueryService } from '../../application/booking/booking-query-service.js';
import type {
  BookingService,
  WalkInRequestInput,
} from '../../application/booking/booking-service.js';
import { authOf, requireAuth, requireRole } from './auth-middleware.js';
import { bodyOf } from './request-body.js';

const walkInOf = (req: Request): WalkInRequestInput => {
  const body = bodyOf(req.body);
  const customer = bodyOf(body.customer);
  return {
    courtId: body.courtId,
    date: body.date,
    startTime: body.startTime,
    endTime: body.endTime,
    customer: { fullName: customer.fullName, phone: customer.phone, consent: customer.consent },
  };
};

/** UC-12 – UC-16 front desk (PA3 FrontDeskController). Staff and Admin only (TC-F07-11). */
export function frontDeskRouter(
  auth: AuthService,
  queries: BookingQueryService,
  bookings: BookingService,
): Router {
  const router = Router();
  router.use('/front-desk', requireAuth(auth), requireRole('STAFF', 'ADMIN'));

  router.get('/front-desk/schedule', async (req, res) => {
    res.json(await queries.schedule(req.query.date));
  });

  router.post('/front-desk/bookings/:id/check-in', async (req, res) => {
    res.json({ booking: await bookings.checkIn(req.params.id) });
  });

  router.post('/front-desk/bookings/:id/no-show', async (req, res) => {
    res.json({ booking: await bookings.markNoShow(req.params.id) });
  });

  router.post('/front-desk/bookings/:id/cancel', async (req, res) => {
    const booking = await bookings.cancelByStaff(
      authOf(res).userId,
      req.params.id,
      bodyOf(req.body).reason,
    );
    res.json({ booking });
  });

  router.post('/front-desk/walk-ins/quote', async (req, res) => {
    res.json({ quote: await bookings.quoteWalkIn(walkInOf(req)) });
  });

  router.post('/front-desk/walk-ins', async (req, res) => {
    const booking = await bookings.createWalkIn(
      authOf(res).userId,
      walkInOf(req),
      bodyOf(req.body).expectedPriceVnd,
    );
    res.status(201).json({ booking });
  });

  return router;
}
