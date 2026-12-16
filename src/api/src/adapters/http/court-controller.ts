import { Router } from 'express';
import type { AuthService } from '../../application/accounts/auth-service.js';
import type { CourtService } from '../../application/courts/court-service.js';
import type { CourtDataInput } from '../../domain/court.js';
import { MSG } from '../../domain/messages.js';
import { requireAuth, requireRole } from './auth-middleware.js';
import { bodyOf } from './request-body.js';

const COURT_FIELDS = ['name', 'location', 'capacity', 'surfaceType'] as const;

/** Public catalog (PA3 CatalogController, UC-04). */
export function catalogRouter(courts: CourtService): Router {
  const router = Router();
  router.get('/courts', async (_req, res) => {
    res.json({ courts: await courts.catalog() });
  });
  return router;
}

/** Court management (PA3 AdminController; UC-17 – UC-19). Admin only. */
export function adminCourtsRouter(auth: AuthService, courts: CourtService): Router {
  const router = Router();
  router.use('/admin/courts', requireAuth(auth), requireRole('ADMIN'));

  router.get('/admin/courts', async (_req, res) => {
    res.json({ courts: await courts.listAll() });
  });

  router.post('/admin/courts', async (req, res) => {
    const body = bodyOf(req.body);
    const court = await courts.create({
      name: body.name,
      location: body.location,
      capacity: body.capacity,
      surfaceType: body.surfaceType,
    });
    res.status(201).json({ court });
  });

  router.patch('/admin/courts/:id', async (req, res) => {
    const body = bodyOf(req.body);
    const changes: Partial<Record<keyof CourtDataInput, unknown>> = {};
    for (const field of COURT_FIELDS) {
      if (field in body) changes[field] = body[field];
    }
    res.json({ court: await courts.update(req.params.id, changes) });
  });

  router.get('/admin/courts/:id/opening-hours/impact', async (req, res) => {
    const bookings = await courts.openingHoursImpact(
      req.params.id,
      req.query.openTime,
      req.query.closeTime,
    );
    res.json({ bookings });
  });

  router.put('/admin/courts/:id/opening-hours', async (req, res) => {
    const body = bodyOf(req.body);
    res.json(await courts.changeOpeningHours(req.params.id, body.openTime, body.closeTime));
  });

  router.post('/admin/courts/:id/activate', async (req, res) => {
    res.json({ court: await courts.activate(req.params.id) });
  });

  router.post('/admin/courts/:id/deactivate', async (req, res) => {
    const result = await courts.deactivate(req.params.id);
    if (result.deactivated) {
      res.json({ court: result.court });
      return;
    }
    // AC-06.4, UC-19 A2.1: refuse and list the bookings that prevent deactivation (D-22).
    res.status(409).json({
      error: {
        code: 'COURT_HAS_ACTIVE_BOOKINGS',
        message: MSG.courtHasActiveBookings,
        bookings: result.blockingBookings,
      },
    });
  });

  return router;
}
