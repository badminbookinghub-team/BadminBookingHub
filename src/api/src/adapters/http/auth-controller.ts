import { Router } from 'express';
import type { AuthService } from '../../application/accounts/auth-service.js';
import type { UserProfile } from '../../domain/user-account.js';
import { authOf, requireAuth } from './auth-middleware.js';
import { clearSessionCookie, readCookie, SESSION_COOKIE, setSessionCookie } from './cookies.js';
import { bodyOf, flag, text } from './request-body.js';

/** The caller's own account data (SCR-07 row 2 shows the phone, D-30). */
const loginView = (u: UserProfile) => ({
  id: u.id,
  fullName: u.fullName,
  email: u.email,
  phone: u.phone,
  role: u.role,
});

/** UC-01 – UC-03 endpoints (PA3 §3.4 AuthController; spec 04 §3). */
export function authRouter(auth: AuthService, options: { readonly secureCookie: boolean }): Router {
  const router = Router();

  router.post('/auth/register', async (req, res) => {
    const body = bodyOf(req.body);
    const user = await auth.register({
      fullName: text(body, 'fullName'),
      phone: text(body, 'phone'),
      email: text(body, 'email'),
      password: text(body, 'password'),
      consent: flag(body, 'consent'),
    });
    res.status(201).json({ user });
  });

  router.post('/auth/login', async (req, res) => {
    const body = bodyOf(req.body);
    const { session, user } = await auth.login(text(body, 'email'), text(body, 'password'));
    setSessionCookie(res, session.id, options.secureCookie);
    res.json({ user: loginView(user) });
  });

  router.post('/auth/logout', async (req, res) => {
    const sessionId = readCookie(req, SESSION_COOKIE);
    if (sessionId !== null) {
      await auth.logout(sessionId);
    }
    clearSessionCookie(res, options.secureCookie);
    res.status(204).end();
  });

  router.get('/auth/me', requireAuth(auth), async (_req, res) => {
    res.json({ user: loginView(await auth.profile(authOf(res).userId)) });
  });

  return router;
}
