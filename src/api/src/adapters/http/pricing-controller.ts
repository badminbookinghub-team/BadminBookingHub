import { Router } from 'express';
import type { AuthService } from '../../application/accounts/auth-service.js';
import type { PricingService } from '../../application/pricing/pricing-service.js';
import { requireAuth, requireRole } from './auth-middleware.js';
import { bodyOf } from './request-body.js';

/** UC-20 price lists and UC-21 public holidays (PA3 AdminController). Admin only. */
export function pricingRouter(auth: AuthService, pricing: PricingService): Router {
  const router = Router();
  router.use(
    ['/admin/courts/:id/price-list', '/admin/public-holidays'],
    requireAuth(auth),
    requireRole('ADMIN'),
  );

  router.get('/admin/courts/:id/price-list', async (req, res) => {
    res.json({ priceList: await pricing.priceListView(req.params.id) });
  });

  router.put('/admin/courts/:id/price-list', async (req, res) => {
    const body = bodyOf(req.body);
    const priceList = await pricing.updatePriceList(req.params.id, {
      normal: body.normal,
      peak: body.peak,
      weekend: body.weekend,
    });
    res.json({ priceList });
  });

  router.get('/admin/public-holidays', async (_req, res) => {
    res.json({ holidays: await pricing.holidays() });
  });

  router.post('/admin/public-holidays', async (req, res) => {
    const body = bodyOf(req.body);
    res.status(201).json({ holiday: await pricing.addHoliday(body.date, body.name) });
  });

  router.delete('/admin/public-holidays/:date', async (req, res) => {
    await pricing.removeHoliday(req.params.date);
    res.status(204).end();
  });

  return router;
}
