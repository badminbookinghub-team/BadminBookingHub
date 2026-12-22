import { fork } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { test as base, expect, type Locator, type Page } from '@playwright/test';
import pg from 'pg';

export { expect };

/** The test date of PA4: Monday 02/11/2026 10:00 in Viet Nam. */
const NOW = '2026-11-02T10:00:00+07:00';
/** Password of every seeded account (PA4 Table 2.5-B). */
export const PASSWORD = 'abc12345';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://bbh:bbh@localhost:5433/bbh_test';

interface System {
  readonly url: string;
  readonly db: pg.Pool;
}

interface Fixtures {
  /** A fresh server and database for this test. */
  readonly system: System;
  /** Opens a page in its own browser context, logged in as the given seeded account. */
  readonly openAs: (account: string | null) => Promise<Page>;
}

async function recreateDatabase(name: string): Promise<string> {
  const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();
  const url = new URL(TEST_DATABASE_URL);
  url.pathname = `/${name}`;
  return url.toString();
}

export const test = base.extend<Fixtures>({
  // Playwright reads the dependencies of a fixture from this pattern; `browserName` is not used.
  system: async ({ browserName: _browserName }, use, info) => {
    const port = 3200 + info.parallelIndex;
    const databaseUrl = await recreateDatabase(`bbh_e2e_${info.parallelIndex}`);
    const server = fork(resolve(import.meta.dirname, 'server.ts'), {
      execArgv: ['--import', 'tsx'],
      env: {
        ...process.env,
        TZ: 'Asia/Ho_Chi_Minh',
        E2E_PORT: String(port),
        E2E_DATABASE_URL: databaseUrl,
        E2E_NOW: NOW,
      },
    });
    const exited = once(server, 'exit');
    await Promise.race([
      once(server, 'message'),
      exited.then(() => {
        throw new Error('The test server stopped before it was ready');
      }),
    ]);
    const db = new pg.Pool({ connectionString: databaseUrl });

    await use({ url: `http://127.0.0.1:${port}`, db });

    await db.end();
    server.kill();
    await exited;
  },

  openAs: async ({ browser, contextOptions, system }, use) => {
    const contexts: { close(): Promise<void> }[] = [];
    await use(async (account) => {
      const context = await browser.newContext({ ...contextOptions, baseURL: system.url });
      contexts.push(context);
      await context.clock.install({ time: new Date(NOW) });
      const page = await context.newPage();
      if (account !== null) {
        const response = await context.request.post('/api/v1/auth/login', {
          headers: { origin: system.url },
          data: { email: `${account}@example.com`, password: PASSWORD },
        });
        expect(response.status(), `log in as ${account}`).toBe(200);
      }
      return page;
    });
    for (const context of contexts) await context.close();
  },
});

export async function submitLogin(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.locator('main form').getByRole('button', { name: 'Đăng nhập', exact: true }).click();
}

/** One 30-minute cell of the availability calendar (SCR-04). */
export function slot(page: Page, court: string, start: string): Locator {
  return page.getByRole('button', { name: new RegExp(`^${court} ${start}–`) });
}

export async function activeBookings(system: System): Promise<{ total_price_vnd: number }[]> {
  const result = await system.db.query<{ total_price_vnd: number }>(
    "SELECT total_price_vnd FROM bookings WHERE status IN ('BOOKED', 'CHECKED_IN')",
  );
  return result.rows;
}
