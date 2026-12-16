/** Spec 16 S16-1 … S16-8: Staff screens against a scripted API. */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi as vitest } from 'vitest';
import { AppRoutes } from '../src/app/AppRoutes';
import { parseDate } from '../src/components/DateField';
import { vi } from '../src/i18n/vi';
import { asUser, mockFetch, renderAt, type FakeResponse } from './support';

afterEach(() => {
  vitest.unstubAllGlobals();
});

const policy = (now: string): FakeResponse => ({
  status: 200,
  body: {
    policy: {
      now,
      today: '2026-11-02',
      currentTime: '00:00',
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
});

const row = (
  id: string,
  over: Partial<{ status: string; actions: object; channel: string; customerName: string }> = {},
) => ({
  id,
  code: `BK-${id}`,
  startTime: '18:00',
  endTime: '19:00',
  durationMinutes: 60,
  channel: 'ONLINE',
  customerName: 'Người Chơi Một',
  customerPhone: '0900000001',
  status: 'BOOKED',
  totalPriceVnd: 120000,
  actions: { checkIn: true, noShow: false, cancel: false },
  ...over,
});

const schedule = (isToday: boolean, rows: object[][]): FakeResponse => ({
  status: 200,
  body: {
    date: '2026-11-02',
    isToday,
    courts: rows.map((bookings, i) => ({
      id: `c${String(i + 1)}`,
      name: `Sân 0${String(i + 1)}`,
      openTime: '05:00',
      closeTime: '23:00',
      currentStatus: isToday ? (i === 0 ? 'IN_USE' : 'FREE') : null,
      bookings,
    })),
  },
});

describe('SCR-08 Daily Schedule (UC-12 – UC-16)', () => {
  it('S16-1 rows with contact; court status only for today', async () => {
    mockFetch({
      'GET /auth/me': asUser('STAFF'),
      'GET /booking-policy': policy('2026-11-02T11:30:00.000Z'),
      'GET /front-desk/schedule': schedule(true, [
        [
          row('A', {
            status: 'CHECKED_IN',
            actions: { checkIn: false, noShow: false, cancel: false },
          }),
        ],
        [row('B', { channel: 'WALK_IN', customerName: 'Khách Lẻ' })],
        [],
      ]),
    });
    renderAt('/front-desk', <AppRoutes />);
    const status = await screen.findByRole('list', { name: vi.schedule.courtStatus });
    expect(within(status).getByText('Sân 01').closest('li')).toHaveTextContent(
      'Sân 01: Đang sử dụng',
    );
    expect(within(status).getByText('Sân 03').closest('li')).toHaveTextContent('Sân 03: Trống');
    expect(screen.getAllByText('0900000001')).toHaveLength(2);
    expect(screen.getByText(vi.schedule.walkInTag)).toBeInTheDocument();
    expect(screen.getByLabelText(vi.schedule.date)).toHaveValue('02/11/2026');
  });

  it('S16-1 another date hides the court status; the date field accepts DD/MM/YYYY', async () => {
    const { calls } = mockFetch({
      'GET /auth/me': asUser('STAFF'),
      'GET /booking-policy': policy('2026-11-02T03:00:00.000Z'),
      'GET /front-desk/schedule': schedule(false, [[row('A')]]),
    });
    renderAt('/front-desk?date=2026-11-03', <AppRoutes />);
    await screen.findByText('0900000001');
    expect(screen.queryByRole('list', { name: vi.schedule.courtStatus })).not.toBeInTheDocument();
    const user = userEvent.setup();
    const field = screen.getByLabelText(vi.schedule.date);
    await user.clear(field);
    await user.type(field, '31/02/2026{Enter}');
    expect(screen.getByText(vi.date.invalid)).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, '05/11/2026{Enter}');
    await waitFor(() => {
      expect(calls.some((c) => c.path === '/front-desk/schedule?date=2026-11-05')).toBe(true);
    });
    await user.click(screen.getByRole('button', { name: vi.date.today }));
    await waitFor(() => {
      expect(calls.some((c) => c.path === '/front-desk/schedule?date=2026-11-02')).toBe(true);
    });
  });

  it('S16-2 buttons follow actions; terminal rows are fully disabled (AC-07.10b)', async () => {
    mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /booking-policy': policy('2026-11-02T03:00:00.000Z'),
      'GET /front-desk/schedule': schedule(true, [
        [
          row('A', { actions: { checkIn: false, noShow: true, cancel: false } }),
          row('B', {
            status: 'COMPLETED',
            actions: { checkIn: false, noShow: false, cancel: false },
          }),
        ],
      ]),
    });
    renderAt('/front-desk', <AppRoutes />);
    const rows = await screen.findAllByRole('row');
    const [first, second] = [rows[1] as HTMLElement, rows[2] as HTMLElement];
    expect(within(first).getByRole('button', { name: /^Đánh dấu vắng mặt Sân 01/ })).toBeEnabled();
    expect(within(first).getByRole('button', { name: /^Check-in/ })).toBeDisabled();
    for (const b of within(second).getAllByRole('button')) expect(b).toBeDisabled();
  });

  it('S16-3 / S16-4 check-in and No-show post, show the result and reload', async () => {
    let tries = 0;
    const { calls } = mockFetch({
      'GET /auth/me': asUser('STAFF'),
      'GET /booking-policy': policy('2026-11-02T03:00:00.000Z'),
      'GET /front-desk/schedule': schedule(true, [
        [row('A', { actions: { checkIn: true, noShow: true, cancel: false } })],
      ]),
      'POST /front-desk/bookings/A/check-in': () => {
        tries += 1;
        return tries === 1
          ? {
              status: 400,
              body: {
                error: {
                  code: 'RULE_VIOLATION',
                  message: 'Check-in chỉ mở từ 17:45 (trước 15 phút)',
                },
              },
            }
          : { status: 200, body: { booking: row('A') } };
      },
      'POST /front-desk/bookings/A/no-show': { status: 200, body: { booking: row('A') } },
    });
    renderAt('/front-desk', <AppRoutes />);
    const user = userEvent.setup();
    const checkIn = await screen.findByRole('button', { name: /^Check-in Sân 01/ });
    await user.click(checkIn);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Check-in chỉ mở từ 17:45 (trước 15 phút)',
    );
    await user.click(screen.getByRole('button', { name: /^Check-in Sân 01/ }));
    expect(await screen.findByText(vi.schedule.checkedIn)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Đánh dấu vắng mặt/ }));
    expect(await screen.findByText(vi.schedule.markedNoShow)).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.path)).toEqual([
      '/front-desk/bookings/A/check-in',
      '/front-desk/bookings/A/check-in',
      '/front-desk/bookings/A/no-show',
    ]);
  });

  it('S16-5 cancel needs a reason, then posts it (AC-07.8, UC-16 A1)', async () => {
    const { calls } = mockFetch({
      'GET /auth/me': asUser('STAFF'),
      'GET /booking-policy': policy('2026-11-02T03:00:00.000Z'),
      'GET /front-desk/schedule': schedule(true, [
        [row('A', { actions: { checkIn: false, noShow: false, cancel: true } })],
      ]),
      'POST /front-desk/bookings/A/cancel': { status: 200, body: { booking: row('A') } },
    });
    renderAt('/front-desk', <AppRoutes />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Hủy đặt sân Sân 01/ }));
    expect(screen.getByRole('button', { name: vi.dialog.back })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: vi.schedule.confirmCancel }));
    expect(screen.getByText(vi.schedule.reasonRequired)).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/cancel'))).toBe(false);
    await user.click(screen.getByRole('radio', { name: vi.schedule.reasonCustomer }));
    await user.click(screen.getByRole('button', { name: vi.schedule.confirmCancel }));
    expect(await screen.findByText(vi.schedule.cancelled)).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/cancel'))?.body).toEqual({
      reason: 'CUSTOMER_REQUEST',
    });
  });

  it('S16-6 empty and error states', async () => {
    mockFetch({
      'GET /auth/me': asUser('STAFF'),
      'GET /booking-policy': policy('2026-11-02T03:00:00.000Z'),
      'GET /front-desk/schedule': schedule(false, [[], []]),
    });
    const first = renderAt('/front-desk', <AppRoutes />);
    expect(await screen.findByText(vi.schedule.empty)).toBeInTheDocument();
    first.unmount();
    mockFetch({
      'GET /auth/me': asUser('STAFF'),
      'GET /booking-policy': policy('2026-11-02T03:00:00.000Z'),
      'GET /front-desk/schedule': { status: 500, body: { error: { code: 'X', message: 'x' } } },
    });
    renderAt('/front-desk', <AppRoutes />);
    expect(await screen.findByText(vi.schedule.loadError)).toBeInTheDocument();
    expect(screen.queryByText(vi.schedule.empty)).not.toBeInTheDocument();
  });

  it('a Player gets the forbidden page', async () => {
    mockFetch({ 'GET /auth/me': asUser('PLAYER') });
    renderAt('/front-desk', <AppRoutes />);
    expect(await screen.findByText(vi.forbidden.title)).toBeInTheDocument();
  });
});

describe('SCR-09 Walk-in Booking (UC-15)', () => {
  const courts = {
    status: 200,
    body: {
      courts: [
        {
          id: 'c1',
          name: 'Sân 01',
          location: 'Khu A',
          capacity: 4,
          surfaceType: 'PVC',
          openTime: '05:00',
          closeTime: '23:00',
          rates: { normal: 80000, peak: 120000, weekend: 120000 },
        },
      ],
    },
  };
  const quote = {
    courtId: 'c1',
    courtName: 'Sân 01',
    date: '2026-11-02',
    startTime: '14:30',
    endTime: '15:30',
    durationMinutes: 60,
    totalPriceVnd: 80000,
    breakdown: [],
  };
  const choose = async () => {
    const user = userEvent.setup();
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Sân 01 (05:00–23:00)' })).toBeInTheDocument();
    });
    await user.selectOptions(screen.getByLabelText(vi.walkIn.court), 'c1');
    return user;
  };

  it('S16-7 start options begin at 14:30 at 14:10; durations stop at closing (AC-07.14)', async () => {
    mockFetch({
      'GET /auth/me': asUser('STAFF'),
      'GET /booking-policy': policy('2026-11-02T07:10:00.000Z'), // 14:10 venue
      'GET /courts': courts,
    });
    renderAt('/front-desk/walk-in', <AppRoutes />);
    const user = await choose();
    const starts = within(screen.getByLabelText(vi.walkIn.start))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(starts[1]).toBe('14:30');
    expect(starts.at(-1)).toBe('22:00');
    await user.selectOptions(screen.getByLabelText(vi.walkIn.start), '21:30');
    const durations = within(screen.getByLabelText(vi.walkIn.duration))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(durations.slice(1)).toEqual(['1 giờ', '1 giờ 30 phút']);
    expect(screen.getByText(vi.walkIn.today('02/11/2026'))).toBeInTheDocument();
  });

  it('S16-9 arrives prefilled from SCR-04; a start that has passed is dropped (D-41)', async () => {
    mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /booking-policy': policy('2026-11-02T07:10:00.000Z'), // 14:10 venue
      'GET /courts': courts,
    });
    const first = renderAt('/front-desk/walk-in?court=c1&start=18:00&minutes=120', <AppRoutes />);
    await waitFor(() => {
      expect(screen.getByLabelText(vi.walkIn.court)).toHaveValue('c1');
    });
    expect(screen.getByLabelText(vi.walkIn.start)).toHaveValue('18:00');
    expect(screen.getByLabelText(vi.walkIn.duration)).toHaveValue('120');
    first.unmount();

    // 09:00 is behind 14:10, so only the court survives.
    mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /booking-policy': policy('2026-11-02T07:10:00.000Z'),
      'GET /courts': courts,
    });
    renderAt('/front-desk/walk-in?court=c1&start=09:00&minutes=120', <AppRoutes />);
    await waitFor(() => {
      expect(screen.getByLabelText(vi.walkIn.court)).toHaveValue('c1');
    });
    expect(screen.getByLabelText(vi.walkIn.start)).toHaveValue('');
    expect(screen.getByLabelText(vi.walkIn.duration)).toHaveValue('');
  });

  it('S16-8 consent error, price change, success back to SCR-08 (AC-07.5, AC-07.6a, A5)', async () => {
    let previews = 0;
    let creates = 0;
    const { calls } = mockFetch({
      'GET /auth/me': asUser('STAFF'),
      'GET /booking-policy': policy('2026-11-02T07:15:00.000Z'), // 14:15 venue
      'GET /courts': courts,
      'GET /front-desk/schedule': schedule(true, [[]]),
      'POST /front-desk/walk-ins/quote': () => {
        previews += 1;
        return previews === 1
          ? {
              status: 400,
              body: {
                error: {
                  code: 'RULE_VIOLATION',
                  message: 'Cần xác nhận khách hàng đã đồng ý với chính sách dữ liệu cá nhân',
                  fields: {
                    consent: 'Cần xác nhận khách hàng đã đồng ý với chính sách dữ liệu cá nhân',
                  },
                },
              },
            }
          : { status: 200, body: { quote } };
      },
      'POST /front-desk/walk-ins': () => {
        creates += 1;
        return creates === 1
          ? {
              status: 409,
              body: { error: { code: 'PRICE_CHANGED', message: 'x', currentPriceVnd: 90000 } },
            }
          : { status: 201, body: { booking: row('W', { channel: 'WALK_IN' }) } };
      },
    });
    renderAt('/front-desk/walk-in', <AppRoutes />);
    const user = await choose();
    await user.selectOptions(screen.getByLabelText(vi.walkIn.start), '14:30');
    await user.selectOptions(screen.getByLabelText(vi.walkIn.duration), '60');
    await user.type(screen.getByLabelText(vi.walkIn.fullName), 'Khách Lẻ');
    await user.type(screen.getByLabelText(vi.walkIn.phone), '0901234567');
    await user.click(screen.getByRole('button', { name: vi.walkIn.preview }));
    const consent = screen.getByRole('checkbox');
    expect(consent).toHaveAccessibleDescription(
      'Cần xác nhận khách hàng đã đồng ý với chính sách dữ liệu cá nhân',
    );
    expect(consent).toHaveFocus();
    expect(screen.getByLabelText(vi.walkIn.fullName)).toHaveValue('Khách Lẻ');

    await user.click(consent);
    await user.click(screen.getByRole('button', { name: vi.walkIn.preview }));
    expect(await screen.findByText('80.000 VND')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: vi.walkIn.submit }));
    expect(await screen.findByText(vi.confirm.priceChanged)).toBeInTheDocument();
    expect(screen.getByText('90.000 VND')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: vi.walkIn.submit }));
    expect(await screen.findByText(vi.schedule.walkInCreated)).toBeInTheDocument();
    const posts = calls.filter((c) => c.path === '/front-desk/walk-ins').map((c) => c.body);
    expect(posts[1]).toEqual({
      courtId: 'c1',
      date: '2026-11-02',
      startTime: '14:30',
      endTime: '15:30',
      customer: { fullName: 'Khách Lẻ', phone: '0901234567', consent: true },
      expectedPriceVnd: 90000,
    });
  });
});

describe('parseDate (BR-36)', () => {
  it('accepts real DD/MM/YYYY dates only', () => {
    expect(parseDate('02/11/2026')).toBe('2026-11-02');
    expect(parseDate(' 29/02/2028 ')).toBe('2028-02-29');
    expect(parseDate('29/02/2026')).toBeNull();
    expect(parseDate('2026-11-02')).toBeNull();
    expect(parseDate('2/11/2026')).toBeNull();
  });
});
