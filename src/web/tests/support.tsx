/** Test helpers: a scripted fetch and rendering inside the session and a memory router. */
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { vi as vitest } from 'vitest';
import { SessionProvider } from '../src/app/session';

export interface FakeResponse {
  readonly status: number;
  readonly body?: unknown;
}

export type Handler = (body: unknown) => FakeResponse | Promise<FakeResponse>;

/** Replaces fetch; `routes` maps "METHOD /path" to a response. Unknown calls answer 404. */
export function mockFetch(routes: Record<string, FakeResponse | Handler>) {
  const calls: { method: string; path: string; body: unknown; init: RequestInit }[] = [];
  const fetchMock = vitest.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const path = url.replace(/^\/api\/v1/, '');
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    calls.push({ method, path, body, init });
    const route = routes[`${method} ${path.split('?')[0] ?? ''}`];
    const res =
      route === undefined
        ? { status: 404, body: { error: { code: 'NOT_FOUND', message: 'x' } } }
        : typeof route === 'function'
          ? await route(body)
          : route;
    return new Response(res.body === undefined ? null : JSON.stringify(res.body), {
      status: res.status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vitest.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

export const asUser = (role: 'PLAYER' | 'STAFF' | 'ADMIN') => ({
  status: 200,
  body: { user: { id: 'u1', fullName: 'Người Dùng', email: 'u@example.com', role } },
});

export const guest = { status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'x' } } };

export function renderAt(path: string, ui: ReactNode) {
  return render(
    <SessionProvider>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </SessionProvider>,
  );
}
