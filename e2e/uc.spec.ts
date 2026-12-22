import type { Page } from '@playwright/test';
import { activeBookings, expect, PASSWORD, slot, submitLogin, test } from './fixtures.js';

const DAY = '/availability?date=2026-11-09';

/** Chooses Sân 01, 18:00–20:00, on the calendar and continues to the confirmation (SCR-05). */
async function chooseSlot(page: Page): Promise<void> {
  await page.goto(DAY);
  await slot(page, 'Sân 01', '18:00').click();
  await slot(page, 'Sân 01', '19:30').click();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(page.getByRole('button', { name: 'Xác nhận đặt sân' })).toBeEnabled();
}

test('UC-02 main flow: a Player logs in', async ({ openAs }) => {
  const page = await openAs(null);
  await page.goto('/login');
  await submitLogin(page, 'player1@example.com', PASSWORD);

  await expect(page.getByRole('heading', { name: 'Danh sách sân' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lịch đặt của tôi' }).first()).toBeVisible();
  const me = await page.request.get('/api/v1/auth/me');
  expect(await me.json()).toMatchObject({ user: { role: 'PLAYER' } });
});

test('UC-02 exception: login is blocked after 10 failed attempts', async ({ openAs }) => {
  const page = await openAs(null);
  await page.goto('/login');
  const attempt = async (password: string): Promise<number> => {
    const response = page.waitForResponse((r) => r.url().endsWith('/auth/login'));
    await submitLogin(page, 'existing@example.com', password);
    return (await response).status();
  };

  for (let i = 1; i <= 10; i++) {
    expect(await attempt('wrongpass'), `attempt ${i}`).toBe(401);
    await expect(page.getByText('Email hoặc mật khẩu không đúng')).toBeVisible();
  }

  // The 11th attempt is refused even with the correct password.
  expect(await attempt(PASSWORD)).toBe(429);
  await expect(page.getByText('Tài khoản tạm khóa đăng nhập 15 phút')).toBeVisible();
  await expect(page.locator('main form button[type=submit]')).toBeDisabled();
  expect((await page.request.get('/api/v1/auth/me')).status()).toBe(401);
});

test('UC-06 main flow: a Player books a free slot', async ({ openAs, system }) => {
  const page = await openAs('player1');
  await chooseSlot(page);
  await expect(page.getByText('240.000 VND').first()).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận đặt sân' }).click();

  await expect(page.getByText('Đặt sân thành công')).toBeVisible();
  expect(await activeBookings(system)).toEqual([{ total_price_vnd: 240_000 }]);
});

test('UC-06 exception: another Player has taken the slot', async ({ openAs, system }) => {
  const winner = await openAs('player1');
  const loser = await openAs('player2');
  await chooseSlot(winner);
  await chooseSlot(loser);
  const observer = await openAs('player3');
  await observer.goto(DAY);
  await expect(slot(observer, 'Sân 01', '18:00')).toHaveAccessibleName(/Trống$/);

  await winner.getByRole('button', { name: 'Xác nhận đặt sân' }).click();
  await expect(winner.getByText('Đặt sân thành công')).toBeVisible();
  // NFR-03: an open calendar shows the change within 5 seconds, without a reload.
  await expect(slot(observer, 'Sân 01', '18:00')).toHaveAccessibleName(/Đã đặt$/, {
    timeout: 5_000,
  });

  await loser.getByRole('button', { name: 'Xác nhận đặt sân' }).click();
  await expect(
    loser.getByRole('alert').filter({ hasText: 'Khung giờ này không còn trống' }),
  ).toBeVisible();
  await expect(slot(loser, 'Sân 01', '18:00')).toHaveAccessibleName(/Đã đặt$/);
  expect(await activeBookings(system)).toHaveLength(1);
});
