/** Spec 21 S21-5 and S21-6: the trial configuration through the real HTTP API and PostgreSQL 16. */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildRuntime, type Runtime } from '../../src/composition-root.js';
import { loadConfig } from '../../src/config.js';
import { AdminClient, ApiCallError, applyTrialConfig } from '../../src/tools/trial-config/apply.js';
import {
  COURT_CREATION_DEFAULTS,
  type TrialConfig,
  TRIAL_CONFIG,
} from '../../src/tools/trial-config/config.js';
import { FakeClock } from '../support/fakes.js';
import { createTestPool, freshMigratedDatabase, testDatabaseUrl } from './support/db.js';

const clock = new FakeClock('2026-12-14T03:00:00Z');
const OPERATOR = { email: 'operator@example.com', password: 'Operator123' };
let pool: pg.Pool;
let runtime: Runtime | undefined;
let server: Server;
let baseUrl = '';
const lines: string[] = [];

const apply = (config: TrialConfig = TRIAL_CONFIG, dryRun = false) =>
  applyTrialConfig(new AdminClient(baseUrl), config, {
    adminEmail: OPERATOR.email,
    adminPassword: OPERATOR.password,
    dryRun,
    defaults: COURT_CREATION_DEFAULTS,
    log: (line) => lines.push(line),
  });

const count = async (sql: string): Promise<number> =>
  Number(((await pool.query(sql)).rows[0] as { n: string }).n);

beforeAll(async () => {
  pool = createTestPool();
  await freshMigratedDatabase(pool);
  // The app needs its own origin for the CSRF check (D-07), so the port is known first.
  server = createServer((req, res) => {
    runtime?.app(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  runtime = buildRuntime(
    loadConfig({ DATABASE_URL: testDatabaseUrl(), APP_ORIGIN: baseUrl, BCRYPT_COST: '10' }),
    { clock },
  );
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await runtime?.close();
  await pool.end();
});

beforeEach(async () => {
  lines.length = 0;
  await pool.query(
    'TRUNCATE bookings, booking_cancellations, sessions, login_attempts, courts, users, public_holidays CASCADE',
  );
  // The trial starts with only the operator's Admin (D-34, `admin:create`).
  await runtime?.userAdmin.bootstrapAdmin({
    fullName: 'Người Vận Hành',
    phone: '0900000099',
    ...OPERATOR,
  });
});

describe('applyTrialConfig against the API (S21-5)', () => {
  it('creates the PA4 baseline, keeps the maintenance court out of the catalog, and a second run writes nothing', async () => {
    const first = await apply();
    expect(first.applied).toBe(first.plan.steps.length);
    expect(await count("SELECT count(*) n FROM courts WHERE status = 'ACTIVE'")).toBe(3);
    expect(await count("SELECT count(*) n FROM courts WHERE status = 'INACTIVE'")).toBe(1);
    expect(await count('SELECT count(*) n FROM price_lists')).toBe(12);
    expect(await count('SELECT count(*) n FROM users')).toBe(1 + TRIAL_CONFIG.accounts.length);
    expect(await count('SELECT count(*) n FROM public_holidays')).toBe(4);

    const catalog = (await (await fetch(`${baseUrl}/api/v1/courts`)).json()) as {
      courts: { name: string; rates: { normal: number } }[];
    };
    expect(catalog.courts.map((c) => c.name)).toEqual(['Sân 01', 'Sân 02', 'Sân 03']);
    expect(catalog.courts.every((c) => c.rates.normal === 80_000)).toBe(true);

    const login = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { Origin: baseUrl, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'player1@example.com', password: 'abc12345' }),
    });
    expect(login.status).toBe(200);
    const consent = await pool.query(
      "SELECT role, consent_at FROM users WHERE email IN ('player1@example.com', 'staff01@example.com', 'admin@example.com') ORDER BY email",
    );
    expect(
      consent.rows.map((r: { role: string; consent_at: Date | null }) => [
        r.role,
        r.consent_at !== null,
      ]),
    ).toEqual([
      ['ADMIN', false],
      ['PLAYER', true],
      ['STAFF', false],
    ]);

    const second = await apply();
    expect(second.plan).toEqual({ steps: [], differences: [] });
    expect(second.applied).toBe(0);
  });

  it('leaves what an Admin changed and reports it', async () => {
    await apply();
    await pool.query("UPDATE courts SET open_time = '06:00' WHERE name = 'Sân 01'");
    await pool.query('UPDATE booking_settings SET advance_window_days = 7');
    lines.length = 0;
    const again = await apply();
    expect(again.applied).toBe(0);
    expect(lines).toEqual([
      '! giữ nguyên: Sân "Sân 01": giờ mở cửa 06:00–23:00, cấu hình mẫu 05:00–23:00',
      '! giữ nguyên: Chính sách advanceWindowDays: 7, cấu hình mẫu 14',
    ]);
    expect(
      (
        (await pool.query("SELECT open_time::text t FROM courts WHERE name = 'Sân 01'"))
          .rows[0] as {
          t: string;
        }
      ).t,
    ).toBe('06:00:00');
  });
});

describe('dry run and refusals (S21-6)', () => {
  it('dryRun lists the steps and writes nothing', async () => {
    const result = await apply(TRIAL_CONFIG, true);
    expect(result.applied).toBe(0);
    expect(lines).toContain('~ sẽ làm: Tạo sân "Sân 01" (Khu A, Thảm PVC)');
    expect(lines.join('\n')).not.toContain('abc12345');
    expect(await count('SELECT count(*) n FROM courts')).toBe(0);
    expect(await count('SELECT count(*) n FROM users')).toBe(1);
  });

  it('stops at the first refused step and names it with the API message', async () => {
    const [good] = TRIAL_CONFIG.courts;
    if (good === undefined) throw new Error('no court');
    const config: TrialConfig = {
      ...TRIAL_CONFIG,
      courts: [good, { ...good, name: 'Sân Lỗi', capacity: 0 }],
    };
    const error: unknown = await apply(config).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiCallError);
    expect((error as ApiCallError).request).toBe('POST /admin/courts');
    expect((error as ApiCallError).status).toBe(400);
    expect(lines.at(-1)).toBe('x lỗi: Tạo sân "Sân Lỗi" (Khu A, Thảm PVC)');
    expect(await count('SELECT count(*) n FROM courts')).toBe(1);
    expect(await count('SELECT count(*) n FROM users')).toBe(1);
  });

  it('refuses a wrong Admin password before reading anything', async () => {
    const error: unknown = await applyTrialConfig(new AdminClient(baseUrl), TRIAL_CONFIG, {
      adminEmail: OPERATOR.email,
      adminPassword: 'wrong-password1',
      dryRun: true,
      defaults: COURT_CREATION_DEFAULTS,
      log: () => undefined,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiCallError);
    expect((error as ApiCallError).request).toBe('POST /auth/login');
    expect((error as ApiCallError).status).toBe(401);
  });
});
