/** Spec 17 S17-1 … S17-8: Admin screens against a scripted API. */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi as vitest } from 'vitest';
import { AppRoutes } from '../src/app/AppRoutes';
import { vi } from '../src/i18n/vi';
import { asUser, mockFetch, renderAt } from './support';

afterEach(() => {
  vitest.unstubAllGlobals();
});

const a = vi.admin;
const court = (id: string, name: string, status = 'ACTIVE') => ({
  id,
  name,
  location: 'Khu A',
  capacity: 4,
  surfaceType: 'Thảm PVC',
  openTime: '05:00',
  closeTime: '23:00',
  status,
});
const courts = {
  status: 200,
  body: { courts: [court('c1', 'Sân 01'), court('c9', 'Sân Bảo Trì', 'INACTIVE')] },
};
const dialog = () => screen.getByRole('dialog');

describe('SCR-10 Court Management (UC-17 – UC-19)', () => {
  it('S17-1 lists courts with status badges; adds a court; shows field errors', async () => {
    let posts = 0;
    const { calls } = mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /admin/courts': courts,
      'POST /admin/courts': () => {
        posts += 1;
        return posts === 1
          ? {
              status: 400,
              body: {
                error: {
                  code: 'RULE_VIOLATION',
                  message: 'x',
                  fields: { name: 'Tên sân đã tồn tại' },
                },
              },
            }
          : { status: 201, body: { court: court('c4', 'Sân 04') } };
      },
    });
    renderAt('/admin/courts', <AppRoutes />);
    const badges = (await screen.findAllByText(a.courts.inactive)).filter((e) =>
      e.classList.contains('badge'),
    );
    expect(badges).toHaveLength(1);
    expect(screen.getByText(a.courts.active)).toHaveClass('badge');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: a.courts.add }));
    const d = dialog();
    await user.type(within(d).getByLabelText(a.courts.name), 'Sân 04');
    await user.type(within(d).getByLabelText(a.courts.location), 'Khu B');
    await user.type(within(d).getByLabelText(a.courts.capacity), '4');
    await user.type(within(d).getByLabelText(a.courts.surface), 'Thảm PVC');
    await user.click(within(d).getByRole('button', { name: a.save }));
    expect(within(d).getByLabelText(a.courts.name)).toHaveAccessibleDescription(
      'Tên sân đã tồn tại',
    );
    await user.click(within(d).getByRole('button', { name: a.save }));
    expect(await screen.findByText(a.courts.saved)).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST').at(-1)?.body).toEqual({
      name: 'Sân 04',
      location: 'Khu B',
      capacity: 4,
      surfaceType: 'Thảm PVC',
    });
  });

  it('S17-2 opening hours: preview lists the kept booking, confirm saves (AC-06.3)', async () => {
    const kept = {
      bookingId: 'b1',
      date: '2026-11-12',
      startTime: '21:00',
      endTime: '22:00',
      customerName: 'Người Chơi Một',
      status: 'BOOKED',
    };
    const { calls } = mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /admin/courts': courts,
      'GET /admin/courts/c1/opening-hours/impact': { status: 200, body: { bookings: [kept] } },
      'PUT /admin/courts/c1/opening-hours': {
        status: 200,
        body: { court: court('c1', 'Sân 01'), keptBookings: [kept] },
      },
    });
    renderAt('/admin/courts', <AppRoutes />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: `${a.courts.changeHours} Sân 01` }));
    const close = within(dialog()).getByLabelText(a.courts.close);
    await user.clear(close);
    await user.type(close, '21:00');
    await user.click(within(dialog()).getByRole('button', { name: a.courts.preview }));
    expect(await screen.findByText(a.courts.kept)).toBeInTheDocument();
    expect(dialog()).toHaveTextContent('12/11/2026 · 21:00–22:00 · Người Chơi Một');
    expect(calls.find((c) => c.path.includes('impact'))?.path).toBe(
      '/admin/courts/c1/opening-hours/impact?openTime=05%3A00&closeTime=21%3A00',
    );
    await user.click(within(dialog()).getByRole('button', { name: a.confirm }));
    expect(await screen.findByText(a.courts.hoursSaved)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
      openTime: '05:00',
      closeTime: '21:00',
    });
  });

  it('S17-3 deactivation refused lists the bookings; activation succeeds (AC-06.4, AC-06.13)', async () => {
    mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /admin/courts': courts,
      'POST /admin/courts/c1/deactivate': {
        status: 409,
        body: {
          error: {
            code: 'COURT_HAS_ACTIVE_BOOKINGS',
            message: 'Không thể ngừng hoạt động sân còn lịch đặt',
            bookings: [
              {
                bookingId: 'b1',
                date: '2026-11-09',
                startTime: '18:00',
                endTime: '19:00',
                customerName: 'Người Chơi Hai',
                status: 'BOOKED',
              },
            ],
          },
        },
      },
      'POST /admin/courts/c9/activate': {
        status: 200,
        body: { court: court('c9', 'Sân Bảo Trì') },
      },
    });
    renderAt('/admin/courts', <AppRoutes />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: `${a.courts.deactivate} Sân 01` }));
    expect(within(dialog()).getByRole('button', { name: a.back })).toHaveFocus();
    await user.click(within(dialog()).getByRole('button', { name: a.courts.deactivate }));
    const alert = await within(dialog()).findByRole('alert');
    expect(alert).toHaveTextContent('Không thể ngừng hoạt động sân còn lịch đặt');
    expect(dialog()).toHaveTextContent('09/11/2026 · 18:00–19:00 · Người Chơi Hai');
    await user.click(within(dialog()).getByRole('button', { name: a.back }));
    await user.click(screen.getByRole('button', { name: `${a.courts.activate} Sân Bảo Trì` }));
    await user.click(within(dialog()).getByRole('button', { name: a.courts.activate }));
    expect(await screen.findByText(a.courts.activated)).toBeInTheDocument();
  });
});

describe('SCR-11 Price List & Public Holidays (UC-20, UC-21)', () => {
  const priceList = {
    courtId: 'c1',
    normal: 80000,
    peak: 120000,
    weekend: 120000,
    peakStart: '17:00',
    peakEnd: '21:00',
  };

  it('S17-4 confirms old → new rates and saves all three (AC-06.6)', async () => {
    const { calls } = mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /admin/courts': courts,
      'GET /admin/public-holidays': { status: 200, body: { holidays: [] } },
      'GET /admin/courts/c1/price-list': { status: 200, body: { priceList } },
      'PUT /admin/courts/c1/price-list': {
        status: 200,
        body: { priceList: { ...priceList, normal: 90000 } },
      },
    });
    renderAt('/admin/prices', <AppRoutes />);
    const user = userEvent.setup();
    const normal = await screen.findByLabelText(a.prices.normal);
    await waitFor(() => {
      expect(normal).toHaveValue('80.000');
    });
    expect(screen.getByText(a.prices.peakPeriod('17:00', '21:00'))).toBeInTheDocument();
    await user.clear(normal);
    await user.type(normal, '90000');
    await user.click(screen.getByRole('button', { name: a.prices.savePrices }));
    expect(
      within(dialog()).getByText(a.prices.rateChange(a.prices.normal, '80.000 VND', '90.000 VND')),
    ).toBeInTheDocument();
    await user.click(within(dialog()).getByRole('button', { name: a.confirm }));
    expect(await screen.findByText(a.prices.pricesSaved)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
      normal: 90000,
      peak: 120000,
      weekend: 120000,
    });
  });

  it('S17-5 holidays: invalid date without a request; add and remove after confirmation (AC-06.7)', async () => {
    let list = [{ date: '2026-01-01', name: 'Tết Dương lịch' }];
    const { calls } = mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /admin/courts': courts,
      'GET /admin/courts/c1/price-list': { status: 200, body: { priceList } },
      'GET /admin/public-holidays': () => ({ status: 200, body: { holidays: list } }),
      'POST /admin/public-holidays': () => {
        list = [...list, { date: '2026-11-16', name: null as unknown as string }];
        return { status: 201, body: { holiday: list.at(-1) } };
      },
      'DELETE /admin/public-holidays/2026-01-01': () => {
        list = list.filter((h) => h.date !== '2026-01-01');
        return { status: 204 };
      },
    });
    renderAt('/admin/prices', <AppRoutes />);
    const user = userEvent.setup();
    expect(await screen.findByText('01/01/2026')).toBeInTheDocument();
    const date = screen.getByRole('textbox', { name: a.prices.holidayDate });
    await user.type(date, '31/02/2026');
    await user.click(screen.getByRole('button', { name: a.prices.addHoliday }));
    expect(date).toHaveAccessibleDescription(vi.date.invalid);
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    await user.clear(date);
    await user.type(date, '16/11/2026');
    await user.click(screen.getByRole('button', { name: a.prices.addHoliday }));
    expect(within(dialog()).getByText(a.prices.addEffect)).toBeInTheDocument();
    await user.click(within(dialog()).getByRole('button', { name: a.confirm }));
    expect(await screen.findByText('16/11/2026')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ date: '2026-11-16' });
    await user.click(screen.getByRole('button', { name: a.prices.remove('01/01/2026') }));
    await user.click(within(dialog()).getByRole('button', { name: a.confirm }));
    await waitFor(() => {
      expect(screen.queryByText('01/01/2026')).not.toBeInTheDocument();
    });
  });
});

describe('SCR-12 User Account Management (UC-22, UC-24)', () => {
  const account = (id: string, email: string, role: string) => ({
    id,
    fullName: 'Người Dùng',
    phone: '0900000001',
    email,
    role,
    deletionRequestedAt: null,
  });

  it('S17-6 create Staff, last-Admin refusal, approve a deletion request (AC-06.8, AC-06.14)', async () => {
    let requests = [
      {
        userId: 'p1',
        fullName: 'Người Chơi Một',
        phone: '0900000001',
        email: 'player1@example.com',
        requestedAt: '2026-11-02T03:00:00.000Z',
        activeBookings: 0,
      },
    ];
    const { calls } = mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /admin/users': {
        status: 200,
        body: { users: [account('a1', 'admin@example.com', 'ADMIN')] },
      },
      'GET /admin/deletion-requests': () => ({ status: 200, body: { requests } }),
      'POST /admin/users': {
        status: 201,
        body: { user: account('s9', 'newstaff@example.com', 'STAFF') },
      },
      'PATCH /admin/users/a1/role': {
        status: 400,
        body: {
          error: {
            code: 'RULE_VIOLATION',
            message: 'Hệ thống phải còn ít nhất một tài khoản Admin',
          },
        },
      },
      'POST /admin/deletion-requests/p1/approve': () => {
        requests = [];
        return { status: 200, body: { user: account('p1', '', 'PLAYER') } };
      },
    });
    renderAt('/admin/users', <AppRoutes />);
    const user = userEvent.setup();
    expect(await screen.findByText(a.users.roles.ADMIN)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: a.users.create }));
    const d = dialog();
    await user.type(within(d).getByLabelText(a.users.fullName), 'Nhân Viên Mới');
    await user.type(within(d).getByLabelText(a.users.phone), '0912345678');
    await user.type(within(d).getByLabelText(a.users.email), 'newstaff@example.com');
    await user.type(within(d).getByLabelText(a.users.password), 'abc12345');
    expect(within(d).queryByRole('checkbox')).not.toBeInTheDocument();
    await user.click(within(d).getByRole('button', { name: a.save }));
    expect(await screen.findByText(a.users.created)).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/admin/users' && c.method === 'POST')?.body).toMatchObject(
      {
        email: 'newstaff@example.com',
        role: 'STAFF',
      },
    );

    await user.click(
      screen.getByRole('button', { name: `${a.users.changeRole} admin@example.com` }),
    );
    await user.selectOptions(within(dialog()).getByLabelText(a.users.newRole), 'STAFF');
    await user.click(within(dialog()).getByRole('button', { name: a.confirm }));
    expect(
      await screen.findByText('Hệ thống phải còn ít nhất một tài khoản Admin'),
    ).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ role: 'STAFF' });

    await user.click(screen.getByRole('tab', { name: /^Yêu cầu xóa tài khoản/ }));
    expect(screen.getByText('02/11/2026 10:00')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: `${a.users.approve} player1@example.com` }),
    );
    expect(within(dialog()).getByText(a.users.approveText)).toBeInTheDocument();
    await user.click(within(dialog()).getByRole('button', { name: a.users.approve }));
    expect(await screen.findByText(a.users.approved)).toBeInTheDocument();
    expect(await screen.findByText(a.users.noRequests)).toBeInTheDocument();
  });
});

describe('SCR-13 Booking Policies (UC-23)', () => {
  it('S17-7 hours on screen, minutes on the API; old/new comparison (AC-06.10)', async () => {
    const { calls } = mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /admin/settings': {
        status: 200,
        body: {
          settings: {
            advanceWindowDays: 14,
            quotaMinutes: 600,
            cancellationDeadlineMinutes: 360,
            updatedAt: 'x',
          },
        },
      },
      'PUT /admin/settings': {
        status: 200,
        body: {
          settings: {
            advanceWindowDays: 7,
            quotaMinutes: 480,
            cancellationDeadlineMinutes: 720,
            updatedAt: 'y',
          },
        },
      },
    });
    renderAt('/admin/policies', <AppRoutes />);
    const user = userEvent.setup();
    const quota = await screen.findByLabelText(a.policies.quota);
    expect(quota).toHaveValue('10');
    const set = async (label: string, value: string) => {
      const f = screen.getByLabelText(label);
      await user.clear(f);
      if (value !== '') await user.type(f, value);
    };
    await set(a.policies.advance, '');
    await user.click(screen.getByRole('button', { name: a.save }));
    expect(screen.getByLabelText(a.policies.advance)).toHaveAccessibleDescription(a.numberRequired);
    await set(a.policies.advance, '7');
    await set(a.policies.quota, '8');
    await set(a.policies.deadline, '12');
    await user.click(screen.getByRole('button', { name: a.save }));
    const rows = within(dialog()).getAllByRole('row');
    expect(rows[1]).toHaveTextContent(`${a.policies.advance}147`);
    expect(rows[2]).toHaveTextContent(`${a.policies.quota}108`);
    await user.click(within(dialog()).getByRole('button', { name: a.confirm }));
    expect(await screen.findByText(a.policies.saved)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
      advanceWindowDays: 7,
      quotaMinutes: 480,
      cancellationDeadlineMinutes: 720,
    });
  });
});

describe('S17-8 access', () => {
  it('Staff gets the forbidden page on Admin screens (AC-06.8)', async () => {
    mockFetch({ 'GET /auth/me': asUser('STAFF') });
    renderAt('/admin/courts', <AppRoutes />);
    expect(await screen.findByText(vi.forbidden.title)).toBeInTheDocument();
  });
});
