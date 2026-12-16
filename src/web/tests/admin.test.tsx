/** Spec 17 S17-1 … S17-8: Admin screens against a scripted API. */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi as vitest } from 'vitest';
import { AppRoutes } from '../src/app/AppRoutes';
import { vi } from '../src/i18n/vi';
import { asUser, mockFetch, renderAt } from './support';

afterEach(() => {
  vitest.unstubAllGlobals();
});

const a = vi.admin;
const dialog = () => screen.getByRole('dialog');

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
