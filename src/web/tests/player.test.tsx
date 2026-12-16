/** Spec 15 S15-1 … S15-8: Player screens against a scripted API. */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi as vitest } from 'vitest';
import { AppRoutes } from '../src/app/AppRoutes';
import { vi } from '../src/i18n/vi';
import { asUser, guest, mockFetch, renderAt, type FakeResponse } from './support';

afterEach(() => {
  vitest.unstubAllGlobals();
  vitest.useRealTimers();
});

const player = {
  status: 200,
  body: {
    user: {
      id: 'p1',
      fullName: 'Người Chơi Một',
      email: 'player1@example.com',
      phone: '0900000001',
      role: 'PLAYER',
    },
  },
};

const policy: FakeResponse = {
  status: 200,
  body: {
    policy: {
      now: '2026-11-02T03:00:00.000Z', // Mon 02/11 10:00 venue time
      today: '2026-11-02',
      currentTime: '10:00',
      advanceWindowDays: 14,
      quotaMinutes: 600,
      cancellationDeadlineMinutes: 360,
      leadTimeMinutes: 30,
      minDurationMinutes: 60,
      slotMinutes: 30,
      checkInOpensBeforeMinutes: 15,
      checkInClosesAfterMinutes: 25,
      peakStart: '17:00',
      peakEnd: '21:00',
    },
  },
};

const court = {
  id: 'c1',
  name: 'Sân 01',
  location: 'Khu A',
  capacity: 4,
  surfaceType: 'Thảm PVC',
  openTime: '05:00',
  closeTime: '23:00',
  rates: { normal: 80000, peak: 150000, weekend: 120000 },
};

/** Slots 17:00 – 21:00 of one court; `booked` lists starts that are taken. */
const grid = (date: string, booked: string[] = []) => {
  const slots = [];
  for (let m = 17 * 60; m < 21 * 60; m += 30) {
    const start = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const end = `${String(Math.floor((m + 30) / 60)).padStart(2, '0')}:${String((m + 30) % 60).padStart(2, '0')}`;
    slots.push({ start, end, status: booked.includes(start) ? 'BOOKED' : 'AVAILABLE' });
  }
  return {
    status: 200,
    body: {
      date,
      courts: [{ id: 'c1', name: 'Sân 01', openTime: '05:00', closeTime: '23:00', slots }],
    },
  };
};

const quote = {
  courtId: 'c1',
  courtName: 'Sân 01',
  date: '2026-11-09',
  startTime: '18:00',
  endTime: '20:00',
  durationMinutes: 120,
  totalPriceVnd: 240000,
  breakdown: [
    {
      band: 'PEAK',
      startTime: '18:00',
      endTime: '20:00',
      blocks: 4,
      hourlyRateVnd: 120000,
      amountVnd: 240000,
    },
  ],
};

const slot = (time: string, word: string) =>
  screen.getByRole('button', { name: new RegExp(`^Sân 01 ${time}–\\d\\d:\\d\\d ${word}$`) });

describe('S15-1 SCR-01 Register (UC-01)', () => {
  it('empty submit: every message, no request; API field errors; success state', async () => {
    let attempt = 0;
    const { calls } = mockFetch({
      'GET /auth/me': guest,
      'POST /auth/register': () => {
        attempt += 1;
        return attempt === 1
          ? {
              status: 400,
              body: {
                error: {
                  code: 'RULE_VIOLATION',
                  message: 'x',
                  fields: {
                    phone: 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0',
                    email: 'Email này đã được đăng ký',
                  },
                },
              },
            }
          : {
              status: 201,
              body: { user: { fullName: 'Lan', phone: '0912345678', email: 'lan@example.com' } },
            };
      },
    });
    renderAt('/register', <AppRoutes />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: vi.register.submit }));
    for (const message of [
      vi.register.fullNameRequired,
      vi.register.phoneInvalid,
      vi.register.emailRequired,
      vi.register.passwordRequired,
      vi.register.consentRequired,
    ]) {
      expect(screen.getByText(message)).toBeInTheDocument();
    }
    expect(screen.getByLabelText(vi.register.fullName)).toHaveFocus();
    expect(calls.some((c) => c.path === '/auth/register')).toBe(false);

    await user.type(screen.getByLabelText(vi.register.fullName), 'Lan');
    await user.type(screen.getByLabelText(vi.register.phone), '123');
    await user.type(screen.getByLabelText(vi.register.email), 'lan@example.com');
    await user.type(screen.getByLabelText(vi.register.password), 'abc12345');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: vi.register.submit }));
    const phone = screen.getByLabelText(vi.register.phone);
    expect(phone).toHaveAccessibleDescription('Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0');
    expect(screen.getByLabelText(vi.register.email)).toHaveAccessibleDescription(
      'Email này đã được đăng ký',
    );
    expect(phone).toHaveFocus();
    expect(screen.getByLabelText(vi.register.fullName)).toHaveValue('Lan');

    await user.clear(phone);
    await user.type(phone, '0912345678');
    await user.click(screen.getByRole('button', { name: vi.register.submit }));
    expect(await screen.findByText(vi.register.successTitle)).toBeInTheDocument();
    expect(screen.getByText(vi.register.consentRecorded)).toBeInTheDocument();
    expect(screen.queryByText('abc12345')).not.toBeInTheDocument();
  });

  it('a server failure shows the service banner', async () => {
    mockFetch({
      'GET /auth/me': guest,
      'POST /auth/register': {
        status: 500,
        body: { error: { code: 'INTERNAL_ERROR', message: 'x' } },
      },
    });
    renderAt('/register', <AppRoutes />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(vi.register.fullName), 'Lan');
    await user.type(screen.getByLabelText(vi.register.phone), '0912345678');
    await user.type(screen.getByLabelText(vi.register.email), 'lan@example.com');
    await user.type(screen.getByLabelText(vi.register.password), 'abc12345');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: vi.register.submit }));
    expect(await screen.findByRole('alert')).toHaveTextContent(vi.register.serviceError);
  });
});

describe('S15-2 SCR-03 Court Catalog (UC-04)', () => {
  it('shows cards with hours, rates and the availability link', async () => {
    mockFetch({ 'GET /auth/me': guest, 'GET /courts': { status: 200, body: { courts: [court] } } });
    renderAt('/courts', <AppRoutes />);
    const card = (await screen.findByRole('heading', { name: 'Sân 01' })).closest('li');
    expect(card).not.toBeNull();
    const c = within(card as HTMLElement);
    expect(c.getByText('05:00 – 23:00')).toBeInTheDocument();
    expect(c.getByRole('cell', { name: '150.000 VND/giờ' })).toBeInTheDocument();
    expect(c.getByRole('link', { name: 'Xem lịch trống Sân 01' })).toHaveAttribute(
      'href',
      '/availability?court=c1',
    );
    expect(screen.getByText(/1 sân đang hoạt động/)).toBeInTheDocument();
    // usePageTitle đặt title trong useEffect, React chạy sau khi commit DOM
    await waitFor(() => expect(document.title).toBe('Danh sách sân – BadminBookingHub'));
  });

  it('empty and error states', async () => {
    mockFetch({ 'GET /auth/me': guest, 'GET /courts': { status: 200, body: { courts: [] } } });
    const first = renderAt('/courts', <AppRoutes />);
    expect(await screen.findByText(vi.catalog.empty)).toBeInTheDocument();
    first.unmount();
    mockFetch({
      'GET /auth/me': guest,
      'GET /courts': { status: 500, body: { error: { code: 'X', message: 'x' } } },
    });
    renderAt('/courts', <AppRoutes />);
    expect(await screen.findByRole('alert')).toHaveTextContent(vi.catalog.loadError);
    expect(screen.queryByRole('heading', { name: 'Sân 01' })).not.toBeInTheDocument();
  });
});

describe('SCR-04 Availability Calendar (UC-05, UC-06)', () => {
  it('S15-3 statuses as text, range selection, one-slot hint, blocked range', async () => {
    mockFetch({
      'GET /auth/me': guest,
      'GET /booking-policy': policy,
      'GET /availability': grid('2026-11-09', ['20:00']),
    });
    renderAt('/availability?date=2026-11-09', <AppRoutes />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Sân 01 18:00–18:30 Trống$/ }));
    expect(screen.getByText(vi.calendar.oneSlotHint)).toBeInTheDocument();
    await user.click(slot('19:30', 'Trống'));
    expect(screen.getAllByRole('button', { name: /Đang chọn$/ })).toHaveLength(4);
    expect(screen.getByText('2 giờ')).toBeInTheDocument();
    expect(screen.getByText(vi.calendar.loginForPrice)).toBeInTheDocument();
    expect(slot('20:00', 'Đã đặt')).toHaveAttribute('aria-disabled', 'true');
    // New start 19:00, then an end beyond the Booked 20:00 slot is refused.
    await user.click(slot('17:00', 'Trống'));
    await user.click(slot('20:30', 'Trống'));
    expect(screen.getByText(vi.calendar.rangeBlocked)).toBeInTheDocument();
  });

  it('S15-3 dates beyond today + N cannot be selected', async () => {
    mockFetch({
      'GET /auth/me': guest,
      'GET /booking-policy': policy,
      'GET /availability': grid('2026-11-17'),
    });
    renderAt('/availability?date=2026-11-17', <AppRoutes />);
    const s = await screen.findByRole('button', { name: /^Sân 01 18:00–18:30 Trống$/ });
    expect(s).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText(/Ngoài thời gian đặt/)).toBeInTheDocument();
  });

  it('S15-4 a polled update that takes a selected slot clears it and announces it', async () => {
    let booked: string[] = [];
    mockFetch({
      'GET /auth/me': guest,
      'GET /booking-policy': policy,
      'GET /availability': () => grid('2026-11-09', booked),
    });
    renderAt('/availability?date=2026-11-09', <AppRoutes />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Sân 01 18:00–18:30 Trống$/ }));
    await user.click(slot('18:30', 'Trống'));
    booked = ['18:30'];
    await waitFor(
      () => {
        expect(screen.getAllByText(vi.calendar.slotTaken).length).toBeGreaterThan(0);
      },
      { timeout: 4000 },
    );
    expect(screen.queryAllByRole('button', { name: /Đang chọn$/ })).toHaveLength(0);
  });

  it('S15-5 a Guest goes to SCR-02; a Player sees the quote and goes to SCR-05', async () => {
    mockFetch({
      'GET /auth/me': guest,
      'GET /booking-policy': policy,
      'GET /availability': grid('2026-11-09'),
    });
    const first = renderAt('/availability?date=2026-11-09', <AppRoutes />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Sân 01 18:00–18:30 Trống$/ }));
    await user.click(slot('19:30', 'Trống'));
    await user.click(screen.getByRole('button', { name: vi.calendar.continue }));
    expect(await screen.findByRole('heading', { name: vi.login.title })).toBeInTheDocument();
    first.unmount();

    const { calls } = mockFetch({
      'GET /auth/me': player,
      'GET /booking-policy': policy,
      'GET /availability': grid('2026-11-09'),
      'POST /bookings/quote': { status: 200, body: { quote } },
    });
    renderAt('/availability?date=2026-11-09', <AppRoutes />);
    await user.click(await screen.findByRole('button', { name: /^Sân 01 18:00–18:30 Trống$/ }));
    await user.click(slot('19:30', 'Trống'));
    expect(await screen.findByText('240.000 VND')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/bookings/quote')?.body).toEqual({
      courtId: 'c1',
      date: '2026-11-09',
      startTime: '18:00',
      endTime: '20:00',
    });
    await user.click(screen.getByRole('button', { name: vi.calendar.continue }));
    expect(await screen.findByRole('heading', { name: vi.confirm.title })).toBeInTheDocument();
  });

  it('lead time: today slots before now + 30 min are disabled', async () => {
    const body = policy.body as { policy: object };
    mockFetch({
      'GET /auth/me': guest,
      // The venue clock comes from the server (D-30): 10:00Z is 17:00 at the venue.
      'GET /booking-policy': {
        status: 200,
        body: { policy: { ...body.policy, now: '2026-11-02T10:00:00.000Z', currentTime: '17:00' } },
      },
      'GET /availability': grid('2026-11-02'),
    });
    renderAt('/availability?date=2026-11-02', <AppRoutes />);
    await waitFor(() => {
      expect(slot('17:00', 'Trống')).toHaveAttribute('aria-disabled', 'true');
    });
    expect(slot('17:30', 'Trống')).toHaveAttribute('aria-disabled', 'false');
  });
});

describe('S15-6 SCR-05 Booking Confirmation (UC-06)', () => {
  const path = '/book?court=c1&date=2026-11-09&start=18:00&end=20:00';
  const booked = {
    id: 'b1',
    code: 'BK-1234ABCD',
    courtId: 'c1',
    courtName: 'Sân 01',
    date: '2026-11-09',
    startTime: '18:00',
    endTime: '20:00',
    durationMinutes: 120,
    totalPriceVnd: 240000,
    status: 'BOOKED',
  };

  it('shows the breakdown and policy, confirms, and shows the success state', async () => {
    const { calls } = mockFetch({
      'GET /auth/me': player,
      'GET /booking-policy': policy,
      'POST /bookings/quote': { status: 200, body: { quote } },
      'POST /bookings': { status: 201, body: { booking: booked } },
    });
    renderAt(path, <AppRoutes />);
    const line = (await screen.findAllByText('18:00–20:00')).find((e) =>
      e.classList.contains('line-time'),
    );
    expect(line?.closest('li')).toHaveTextContent('18:00–20:00 · 4 × 60.000 VND (mỗi 30 phút)');
    expect(screen.getByText(vi.confirm.band.PEAK)).toHaveClass('band-peak');
    expect(await screen.findByText(vi.confirm.cancelRule('6'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: vi.confirm.submit }));
    expect(await screen.findByText(vi.confirm.successTitle)).toBeInTheDocument();
    expect(screen.getByText(/BK-1234ABCD/)).toBeInTheDocument();
    expect(screen.getByText(vi.confirm.checkInReminder('17:45', '18:25'))).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/bookings')?.body).toMatchObject({
      expectedPriceVnd: 240000,
    });
  });

  it('a changed price needs a second confirmation with the new total (A5)', async () => {
    let tries = 0;
    const { calls } = mockFetch({
      'GET /auth/me': player,
      'GET /booking-policy': policy,
      'POST /bookings/quote': { status: 200, body: { quote } },
      'POST /bookings': () => {
        tries += 1;
        return tries === 1
          ? {
              status: 409,
              body: { error: { code: 'PRICE_CHANGED', message: 'x', currentPriceVnd: 300000 } },
            }
          : { status: 201, body: { booking: { ...booked, totalPriceVnd: 300000 } } };
      },
    });
    renderAt(path, <AppRoutes />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: vi.confirm.submit }));
    expect(await screen.findByText(vi.confirm.priceChanged)).toBeInTheDocument();
    expect(screen.getAllByText('300.000 VND').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: vi.confirm.confirmNew }));
    expect(await screen.findByText(vi.confirm.successTitle)).toBeInTheDocument();
    expect(
      calls
        .filter((c) => c.path === '/bookings')
        .map((c) => (c.body as { expectedPriceVnd: number }).expectedPriceVnd),
    ).toEqual([240000, 300000]);
  });

  it('a rule error shows the banner with the earliest start and Chọn giờ khác', async () => {
    mockFetch({
      'GET /auth/me': player,
      'GET /booking-policy': policy,
      'POST /bookings/quote': {
        status: 400,
        body: {
          error: {
            code: 'RULE_VIOLATION',
            message: 'Phải đặt trước giờ chơi ít nhất 30 phút',
            details: { earliestStart: '2026-11-02T18:00' },
          },
        },
      },
    });
    renderAt(path, <AppRoutes />);
    expect(await screen.findByText('Phải đặt trước giờ chơi ít nhất 30 phút')).toBeInTheDocument();
    expect(screen.getByText(`${vi.confirm.earliest}: 18:00 02/11/2026`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: vi.confirm.pickOther })).toBeInTheDocument();
  });

  it('a taken slot returns to SCR-04 with the message (A3)', async () => {
    mockFetch({
      'GET /auth/me': player,
      'GET /booking-policy': policy,
      'GET /availability': grid('2026-11-09', ['18:00']),
      'POST /bookings/quote': { status: 200, body: { quote } },
      'POST /bookings': {
        status: 409,
        body: { error: { code: 'SLOT_TAKEN', message: 'Khung giờ này không còn trống' } },
      },
    });
    renderAt(path, <AppRoutes />);
    await userEvent.click(await screen.findByRole('button', { name: vi.confirm.submit }));
    // The title is the date (Penpot SCR-04); the page name leads it for screen readers.
    expect(
      await screen.findByRole('heading', { name: new RegExp(`^${vi.calendar.title}:`) }),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Khung giờ này không còn trống');
  });
});

describe('S15-7 SCR-06 My Bookings (UC-10, UC-11)', () => {
  const item = (id: string, onlineCancel: string, status = 'BOOKED') => ({
    id,
    code: `BK-${id}`,
    courtId: 'c1',
    courtName: 'Sân 01',
    date: '2026-11-03',
    startTime: '16:00',
    endTime: '18:00',
    durationMinutes: 120,
    totalPriceVnd: 160000,
    status,
    onlineCancel,
  });

  it('tabs, quota, cancel options, and the cancel dialog', async () => {
    let cancelled = false;
    const { calls } = mockFetch({
      'GET /auth/me': player,
      'GET /me/bookings': () => ({
        status: 200,
        body: {
          upcoming: [
            item('A1', cancelled ? 'NONE' : 'ALLOWED', cancelled ? 'CANCELLED' : 'BOOKED'),
            item('A2', 'CONTACT_VENUE'),
          ],
          past: [item('P1', 'NONE', 'COMPLETED')],
          quota: { usedMinutes: cancelled ? 120 : 240, quotaMinutes: 600 },
        },
      }),
      'POST /me/bookings/A1/cancel': () => {
        cancelled = true;
        return { status: 200, body: { booking: item('A1', 'NONE', 'CANCELLED') } };
      },
    });
    renderAt('/my-bookings', <AppRoutes />);
    expect(await screen.findByText(vi.myBookings.quotaUsed('4', '10'))).toBeInTheDocument();
    expect(screen.getByText(vi.myBookings.contactVenue)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: vi.myBookings.cancel })).toHaveLength(1);
    expect(screen.getAllByText('Giá đã chốt:', { exact: false })).toHaveLength(2);

    const user = userEvent.setup();
    const opener = screen.getByRole('button', { name: vi.myBookings.cancel });
    await user.click(opener);
    expect(screen.getByRole('button', { name: vi.dialog.back })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: vi.myBookings.confirmCancel }));
    expect(await screen.findByText(vi.myBookings.cancelled)).toBeInTheDocument();
    expect(await screen.findByText(vi.myBookings.quotaUsed('2', '10'))).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/me/bookings/A1/cancel')).toBe(
      true,
    );
    expect(screen.queryAllByRole('button', { name: vi.myBookings.cancel })).toHaveLength(0);

    await user.click(screen.getByRole('tab', { name: vi.myBookings.past }));
    expect(screen.getByText(/BK-P1/)).toBeInTheDocument();
    expect(screen.getByText(vi.status.COMPLETED)).toBeInTheDocument();
  });

  it('an empty tab offers Tìm sân', async () => {
    mockFetch({
      'GET /auth/me': player,
      'GET /me/bookings': {
        status: 200,
        body: { upcoming: [], past: [], quota: { usedMinutes: 0, quotaMinutes: 600 } },
      },
    });
    renderAt('/my-bookings', <AppRoutes />);
    expect(await screen.findByText(vi.myBookings.empty)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: vi.myBookings.findCourt })).toHaveAttribute(
      'href',
      '/availability',
    );
  });
});

describe('S15-8 SCR-07 My Account (UC-24, UC-03)', () => {
  it('shows own data, sends or refuses the deletion request, logs out', async () => {
    let refuse = true;
    mockFetch({
      'GET /auth/me': player,
      'POST /me/deletion-request': () =>
        refuse
          ? {
              status: 400,
              body: {
                error: {
                  code: 'RULE_VIOLATION',
                  message: 'Bạn còn lịch đặt chưa hoàn thành nên chưa thể yêu cầu xóa tài khoản',
                },
              },
            }
          : { status: 200, body: { deletionRequestedAt: '2026-11-02T03:00:00.000Z' } },
      'POST /auth/logout': { status: 204 },
    });
    renderAt('/account', <AppRoutes />);
    expect(await screen.findByText('0900000001')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: vi.account.deleteRequest }));
    await user.click(screen.getByRole('button', { name: vi.account.send }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bạn còn lịch đặt chưa hoàn thành nên chưa thể yêu cầu xóa tài khoản',
    );
    refuse = false;
    await user.click(screen.getByRole('button', { name: vi.account.deleteRequest }));
    await user.click(screen.getByRole('button', { name: vi.account.send }));
    expect(await screen.findByRole('alert')).toHaveTextContent(vi.account.sent);
    await act(async () => {
      await user.click(screen.getAllByRole('button', { name: vi.nav.logout })[0] as HTMLElement);
    });
    expect(await screen.findByRole('heading', { name: vi.login.title })).toBeInTheDocument();
  });
});

/**
 * D-41: SCR-03 and SCR-04 stay public for Staff and Admin, but they never book online. The
 * selection goes to the front desk instead: the walk-in form for today, the schedule otherwise.
 */
describe('SCR-04 for Staff and Admin (D-41)', () => {
  const courts = { status: 200, body: { courts: [court] } };

  it("an Admin's selection of today opens the walk-in form, prefilled", async () => {
    mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /booking-policy': policy,
      'GET /courts': courts,
      'GET /availability': grid('2026-11-02'),
    });
    renderAt('/availability?date=2026-11-02', <AppRoutes />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Sân 01 18:00–18:30 Trống$/ }));
    await user.click(slot('19:30', 'Trống'));
    expect(screen.queryByText(vi.calendar.loginForPrice)).not.toBeInTheDocument();
    expect(screen.getByText(vi.calendar.frontDeskNote)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: vi.calendar.frontDeskWalkIn }));
    expect(await screen.findByRole('heading', { name: vi.walkIn.title })).toBeInTheDocument();
    expect(screen.getByLabelText(vi.walkIn.court)).toHaveValue('c1');
    expect(screen.getByLabelText(vi.walkIn.start)).toHaveValue('18:00');
    expect(screen.getByLabelText(vi.walkIn.duration)).toHaveValue('120');
  });

  it("a Staff selection on another day opens that day's schedule", async () => {
    const { calls } = mockFetch({
      'GET /auth/me': asUser('STAFF'),
      'GET /booking-policy': policy,
      'GET /courts': courts,
      'GET /availability': grid('2026-11-09'),
    });
    renderAt('/availability?date=2026-11-09', <AppRoutes />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Sân 01 18:00–18:30 Trống$/ }));
    await user.click(slot('19:30', 'Trống'));
    expect(screen.getByText(vi.calendar.frontDeskOtherDay)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: vi.calendar.frontDeskSchedule('09/11') }));
    await waitFor(() => {
      expect(
        calls.some(
          (c) => c.path.startsWith('/front-desk/schedule') && c.path.includes('2026-11-09'),
        ),
      ).toBe(true);
    });
  });
});
