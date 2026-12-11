import { Router } from 'express';
import type { AuthService } from '../../application/accounts/auth-service.js';
import type { SettingsService } from '../../application/settings/settings-service.js';
import { requireAuth, requireRole } from './auth-middleware.js';
import { bodyOf } from './request-body.js';

/** UC-23 booking policies (PA3 AdminController; spec 05 §3). Admin only. */
export function settingsRouter(auth: AuthService, settings: SettingsService): Router {
  const router = Router();
  // Public: the values every booking screen shows (D-30); never cached, it carries the venue clock.
  router.get('/booking-policy', async (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ policy: await settings.publicView() });
  });

  router.use('/admin/settings', requireAuth(auth), requireRole('ADMIN'));

  router.get('/admin/settings', async (_req, res) => {
    res.json({ settings: await settings.adminView() });
  });

  router.put('/admin/settings', async (req, res) => {
    const body = bodyOf(req.body);
    const saved = await settings.updateAdminPolicy({
      advanceWindowDays: body.advanceWindowDays,
      quotaMinutes: body.quotaMinutes,
      cancellationDeadlineMinutes: body.cancellationDeadlineMinutes,
    });
    res.json({ settings: saved });
  });

  return router;
}
