import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { authApi, type Role, type SessionUser } from '../api/auth';
import { ApiError, setUnauthorizedHandler } from '../api/client';

/** Home screen of each role after login (UC-02 step 8, AC-01.6). */
export const ROLE_HOME: Readonly<Record<Role, string>> = {
  PLAYER: '/courts',
  STAFF: '/front-desk',
  ADMIN: '/admin/courts',
};

/** The Guest start screen is the court catalog (SCR-03). */
export const homeOf = (user: SessionUser | null): string =>
  user === null ? '/courts' : ROLE_HOME[user.role];

interface SessionState {
  /** undefined while GET /auth/me is pending. */
  readonly user: SessionUser | null | undefined;
  readonly login: (email: string, password: string) => Promise<SessionUser>;
  readonly logout: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { readonly children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    setUnauthorizedHandler(() => {
      setUser(null);
    });
    authApi.me().then(
      ({ user: me }) => {
        if (active) setUser(me);
      },
      (error: unknown) => {
        if (active) setUser(null);
        if (!(error instanceof ApiError)) throw error;
      },
    );
    return () => {
      active = false;
      setUnauthorizedHandler(() => undefined);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user: me } = await authApi.login(email, password);
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(() => ({ user, login, logout }), [user, login, logout]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const state = useContext(SessionContext);
  if (state === null) throw new Error('useSession must be used inside SessionProvider');
  return state;
}
