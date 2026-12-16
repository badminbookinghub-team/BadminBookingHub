/** Spec 14 S14-1 and S14-7: API client and BR-36 formatting. */
import { afterEach, describe, expect, it, vi as vitest } from 'vitest';
import { ApiError, apiRequest, setUnauthorizedHandler } from '../src/api/client';
import { formatDate, formatDuration, formatVnd } from '../src/i18n/format';
import { pageTitle, vi } from '../src/i18n/vi';
import { mockFetch } from './support';

afterEach(() => {
  vitest.unstubAllGlobals();
  setUnauthorizedHandler(() => undefined);
});

describe('apiRequest (D-06, D-07)', () => {
  it('sends JSON with same-origin credentials and returns the body', async () => {
    const { calls } = mockFetch({ 'POST /bookings/quote': { status: 200, body: { quote: 1 } } });
    expect(await apiRequest('POST', '/bookings/quote', { a: 1 })).toEqual({ quote: 1 });
    expect(calls[0]?.init).toMatchObject({
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: '{"a":1}',
    });
  });

  it('returns undefined for 204 and sends no content type without a body', async () => {
    const { calls } = mockFetch({ 'POST /auth/logout': { status: 204 } });
    expect(await apiRequest('POST', '/auth/logout')).toBeUndefined();
    expect(calls[0]?.init.headers).toEqual({});
  });

  it('turns the error body into an ApiError', async () => {
    mockFetch({
      'POST /bookings': {
        status: 409,
        body: {
          error: {
            code: 'PRICE_CHANGED',
            message: 'Giá đã thay đổi',
            fields: { a: 'b' },
            details: { earliestStart: '2026-11-02T18:00' },
            currentPriceVnd: 150000,
            lockedUntil: '2026-11-02T03:15:00.000Z',
          },
        },
      },
    });
    const err = (await apiRequest('POST', '/bookings', {}).catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 409,
      code: 'PRICE_CHANGED',
      message: 'Giá đã thay đổi',
      fields: { a: 'b' },
      details: { earliestStart: '2026-11-02T18:00' },
      currentPriceVnd: 150000,
    });
    expect(err.lockedUntil?.toISOString()).toBe('2026-11-02T03:15:00.000Z');
  });

  it('reports network failures and non-JSON answers with status 0', async () => {
    vitest.stubGlobal(
      'fetch',
      vitest.fn(() => Promise.reject(new TypeError('offline'))),
    );
    await expect(apiRequest('GET', '/courts')).rejects.toMatchObject({
      status: 0,
      message: vi.network,
    });
    vitest.stubGlobal(
      'fetch',
      vitest.fn(() => Promise.resolve(new Response('<html>', { status: 502 }))),
    );
    await expect(apiRequest('GET', '/courts')).rejects.toMatchObject({ status: 502 });
  });

  it('a 401 ends the client session except for login and /auth/me (NFR-16)', async () => {
    const handler = vitest.fn();
    setUnauthorizedHandler(handler);
    const unauth = { status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'x' } } };
    mockFetch({ 'GET /me/bookings': unauth, 'POST /auth/login': unauth, 'GET /auth/me': unauth });
    await apiRequest('POST', '/auth/login', {}).catch(() => undefined);
    await apiRequest('GET', '/auth/me').catch(() => undefined);
    expect(handler).not.toHaveBeenCalled();
    await apiRequest('GET', '/me/bookings').catch(() => undefined);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('formatting (BR-36)', () => {
  it('formats dates, money and durations', () => {
    expect(formatDate('2026-11-02')).toBe('02/11/2026');
    expect(formatVnd(80000)).toBe('80.000 VND');
    expect(formatVnd(1200000)).toBe('1.200.000 VND');
    expect(formatVnd(0)).toBe('0 VND');
    expect(formatDuration(90)).toBe('1 giờ 30 phút');
    expect(formatDuration(120)).toBe('2 giờ');
    expect(formatDuration(30)).toBe('30 phút');
    expect(pageTitle('Đăng nhập')).toBe('Đăng nhập – BadminBookingHub');
  });
});
