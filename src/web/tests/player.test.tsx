/** Spec 15 S15-1 … S15-8: Player screens against a scripted API. */
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi as vitest } from 'vitest';
import { AppRoutes } from '../src/app/AppRoutes';
import { vi } from '../src/i18n/vi';
import { guest, mockFetch, renderAt } from './support';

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
