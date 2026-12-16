import { Router } from 'express';
import type { AvailabilityService } from '../../application/availability/availability-service.js';

/** Public availability calendar (PA3 AvailabilityController; UC-05, ADR-005 polling). */
export function availabilityRouter(availability: AvailabilityService): Router {
  const router = Router();
  router.get('/availability', async (req, res) => {
    const view = await availability.forDate(req.query.date);
    res.set('Cache-Control', 'no-store').json(view);
  });
  return router;
}
