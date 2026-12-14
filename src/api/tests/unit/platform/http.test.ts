/** Spec 03 S03-6 … S03-8: ErrorMapper, CSRF guard and the HTTP shell (D-06, D-07). */
import express, { Router } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, UnauthenticatedError } from '../../../src/adapters/http/http-errors.js';
import { toHttpError, type ErrorBody } from '../../../src/adapters/http/error-mapper.js';
import { createApp } from '../../../src/app.js';
import {
  InvalidCredentialsError,
  InvalidTransitionError,
  LoginLockedError,
  NotFoundError,
  PriceChangedError,
  RuleViolationError,
  SlotTakenError,
} from '../../../src/domain/errors.js';
import { Money } from '../../../src/domain/money.js';

const ORIGIN = 'http://localhost:5173';

describe('S03-6 ErrorMapper', () => {
  it('maps a rule violation to 400 with field messages (NFR-09)', () => {
    const e = new RuleViolationError([
      {
        code: 'PHONE_INVALID',
        field: 'phone',
        message: 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0',
      },
      { code: 'CONSENT_REQUIRED', field: 'consent', message: 'Cần đồng ý' },
      { code: 'OTHER', field: 'phone', message: 'second phone message' },
      { code: 'GENERAL', message: 'no field' },
    ]);
    expect(toHttpError(e)).toEqual({
      status: 400,
      unexpected: false,
      body: {
        error: {
          code: 'RULE_VIOLATION',
          message: 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0',
          fields: {
            phone: 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0',
            consent: 'Cần đồng ý',
          },
        },
      },
    });
  });

  it('omits fields when no violation names a field', () => {
    const http = toHttpError(RuleViolationError.single('X', 'Thông báo'));
    expect(http.body).toEqual({ error: { code: 'RULE_VIOLATION', message: 'Thông báo' } });
  });

  it.each([
    [
      new InvalidTransitionError(
        'COMPLETED',
        'CHECKED_IN',
        'Đặt sân đã kết thúc, không thể thay đổi trạng thái',
      ),
      400,
      'INVALID_TRANSITION',
    ],
    [new InvalidCredentialsError(), 401, 'INVALID_CREDENTIALS'],
    [new UnauthenticatedError(), 401, 'UNAUTHENTICATED'],
    [new ForbiddenError(), 403, 'FORBIDDEN'],
    [new NotFoundError(), 404, 'NOT_FOUND'],
    [new SlotTakenError(), 409, 'SLOT_TAKEN'],
  ])('maps %o to %i', (error, status, code) => {
    const http = toHttpError(error);
    expect(http.status).toBe(status);
    expect(http.body.error.code).toBe(code);
    expect(http.body.error.message).toBe((error as Error).message);
    expect(http.unexpected).toBe(false);
  });

  it('includes the current price for PriceChangedError', () => {
    expect(toHttpError(new PriceChangedError(Money.of(200_000)))).toEqual({
      status: 409,
      unexpected: false,
      body: {
        error: {
          code: 'PRICE_CHANGED',
          message: 'Giá đã thay đổi, vui lòng xác nhận lại',
          currentPriceVnd: 200_000,
        },
      },
    });
  });

  it('includes lockedUntil for LoginLockedError (NFR-04: HTTP 429)', () => {
    const until = new Date('2026-11-02T03:24:00Z');
    expect(toHttpError(new LoginLockedError(until))).toEqual({
      status: 429,
      unexpected: false,
      body: {
        error: {
          code: 'LOGIN_LOCKED',
          message: 'Tài khoản tạm khóa đăng nhập 15 phút',
          lockedUntil: '2026-11-02T03:24:00.000Z',
        },
      },
    });
  });

  it('hides unexpected errors behind a generic 500', () => {
    const http = toHttpError(new Error('relation "users" does not exist'));
    expect(http).toEqual({
      status: 500,
      unexpected: true,
      body: {
        error: { code: 'INTERNAL_ERROR', message: 'Hệ thống đang gặp sự cố, vui lòng thử lại sau' },
      },
    });
  });
});

/** App with a probe router that echoes the body or throws a given error. */
function probeApp(logError = vi.fn()) {
  const router = Router();
  router.post('/probe', (req, res) => {
    res.json({ received: req.body as unknown });
  });
  router.get('/probe', (_req, res) => {
    res.json({ ok: true });
  });
  router.get('/boom', () => {
    throw new Error('secret database detail');
  });
  router.get('/slot', () => {
    throw new SlotTakenError();
  });
  return { app: createApp({ appOrigin: ORIGIN, routers: [router], logError }), logError };
}

describe('S03-7 CSRF guard (D-07)', () => {
  it('passes a POST with the application Origin', async () => {
    const res = await request(probeApp().app)
      .post('/api/v1/probe')
      .set('Origin', ORIGIN)
      .send({ a: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: { a: 1 } });
  });

  it('rejects a POST from a foreign Origin with 403', async () => {
    const res = await request(probeApp().app)
      .post('/api/v1/probe')
      .set('Origin', 'https://evil.example')
      .send({ a: 1 });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: { code: 'FORBIDDEN', message: 'Bạn không có quyền truy cập trang này' },
    });
  });

  it('accepts a matching Referer when Origin is absent', async () => {
    const res = await request(probeApp().app)
      .post('/api/v1/probe')
      .set('Referer', `${ORIGIN}/dat-san`)
      .send({ a: 1 });
    expect(res.status).toBe(200);
  });

  it('rejects a POST with neither Origin nor Referer', async () => {
    const res = await request(probeApp().app).post('/api/v1/probe').send({ a: 1 });
    expect(res.status).toBe(403);
  });

  it('lets GET requests through without Origin', async () => {
    const res = await request(probeApp().app).get('/api/v1/probe');
    expect(res.status).toBe(200);
  });

  it('rejects a non-JSON body with 415', async () => {
    const res = await request(probeApp().app)
      .post('/api/v1/probe')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'text/plain')
      .send('a=1');
    expect(res.status).toBe(415);
    expect((res.body as ErrorBody).error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('rejects malformed JSON with 400', async () => {
    const res = await request(probeApp().app)
      .post('/api/v1/probe')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/json')
      .send('{"a":');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: 'MALFORMED_REQUEST', message: 'Yêu cầu không hợp lệ' },
    });
  });

  it('accepts a POST without a body', async () => {
    const res = await request(probeApp().app).post('/api/v1/probe').set('Origin', ORIGIN);
    expect(res.status).toBe(200);
  });
});

describe('S03-8 HTTP shell', () => {
  it('serves the health check', async () => {
    const res = await request(probeApp().app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('returns a JSON 404 for an unknown API route', async () => {
    const res = await request(probeApp().app).get('/api/v1/khong-ton-tai');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Không tìm thấy dữ liệu yêu cầu' },
    });
  });

  it('maps a domain error thrown by a route', async () => {
    const res = await request(probeApp().app).get('/api/v1/slot');
    expect(res.status).toBe(409);
    expect((res.body as ErrorBody).error.message).toBe('Khung giờ này không còn trống');
  });

  it('logs an unexpected error and does not leak it', async () => {
    const { app, logError } = probeApp();
    const res = await request(app).get('/api/v1/boom');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret');
    expect(logError).toHaveBeenCalledOnce();
  });

  it('is a plain Express app', () => {
    expect(typeof probeApp().app.listen).toBe('function');
    expect(express).toBeDefined();
  });
});
