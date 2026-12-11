import { apiRequest } from './client';

export type Role = 'PLAYER' | 'STAFF' | 'ADMIN';

/** The logged-in user (GET /auth/me, POST /auth/login). */
export interface SessionUser {
  readonly id: string;
  readonly fullName: string | null;
  readonly email: string | null;
  readonly phone?: string | null;
  readonly role: Role;
}

export const authApi = {
  me: () => apiRequest<{ user: SessionUser }>('GET', '/auth/me'),
  login: (email: string, password: string) =>
    apiRequest<{ user: SessionUser }>('POST', '/auth/login', { email, password }),
  logout: () => apiRequest<undefined>('POST', '/auth/logout'),
};
