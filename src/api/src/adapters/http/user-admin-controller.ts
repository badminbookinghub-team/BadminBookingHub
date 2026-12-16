import { Router, type Request } from 'express';
import type { AuthService } from '../../application/accounts/auth-service.js';
import type { NewAccountInput } from '../../application/accounts/new-account.js';
import type { UserAdminService } from '../../application/accounts/user-admin-service.js';
import { authOf, requireAuth, requireRole } from './auth-middleware.js';
import { bodyOf, flag, text } from './request-body.js';

const accountOf = (req: Request): NewAccountInput => {
  const body = bodyOf(req.body);
  return {
    fullName: text(body, 'fullName'),
    phone: text(body, 'phone'),
    email: text(body, 'email'),
    password: text(body, 'password'),
    role: body.role,
    consent: flag(body, 'consent'),
  };
};

/** UC-22 account management (PA3 AdminController, SCR-12). Admin only (AC-06.8). */
export function userAdminRouter(auth: AuthService, users: UserAdminService): Router {
  const router = Router();
  router.use(['/admin/users', '/admin/deletion-requests'], requireAuth(auth), requireRole('ADMIN'));

  router.get('/admin/users', async (_req, res) => {
    res.json({ users: await users.list() });
  });

  router.post('/admin/users', async (req, res) => {
    res.status(201).json({ user: await users.create(accountOf(req)) });
  });

  router.patch('/admin/users/:id/role', async (req, res) => {
    res.json({ user: await users.changeRole(req.params.id, bodyOf(req.body).role) });
  });

  router.get('/admin/deletion-requests', async (_req, res) => {
    res.json({ requests: await users.deletionRequests() });
  });

  router.post('/admin/deletion-requests/:userId/approve', async (req, res) => {
    res.json({ user: await users.approveDeletion(req.params.userId) });
  });

  return router;
}

/** UC-24 Request Account Deletion (PA3 PlayerController, SCR-07). Players only. */
export function deletionRequestRouter(auth: AuthService, users: UserAdminService): Router {
  const router = Router();
  router.post(
    '/me/deletion-request',
    requireAuth(auth),
    requireRole('PLAYER'),
    async (_req, res) => {
      res.json(await users.requestDeletion(authOf(res).userId));
    },
  );
  return router;
}
