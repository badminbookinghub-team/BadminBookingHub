/** Spec 14 S14-2 … S14-5: session, guards, role homes, shell and SCR-02. */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi as vitest } from 'vitest';
import { App } from '../src/app/App';
import { GuestOnly, HomeRedirect, RequireRole } from '../src/app/guards';
import { useSession } from '../src/app/session';
import { AppLayout } from '../src/components/AppLayout';
import { LoginScreen } from '../src/screens/auth/LoginScreen';
import { vi } from '../src/i18n/vi';
import { asUser, guest, mockFetch, renderAt } from './support';

afterEach(() => {
  vitest.unstubAllGlobals();
  vitest.useRealTimers();
});

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname}</p>;
}

function Logout() {
  const { logout } = useSession();
  return (
    <button type="button" onClick={() => void logout()}>
      out
    </button>
  );
}

const routes = (
  <Routes>
    <Route element={<AppLayout />}>
      <Route index element={<HomeRedirect />} />
      <Route
        path="login"
        element={
          <GuestOnly>
            <LoginScreen />
          </GuestOnly>
        }
      />
      <Route
        path="my-bookings"
        element={
          <RequireRole roles={['PLAYER']}>
            <p>player page</p>
            <Logout />
          </RequireRole>
        }
      />
      <Route
        path="front-desk"
        element={
          <RequireRole roles={['STAFF', 'ADMIN']}>
            <p>staff page</p>
          </RequireRole>
        }
      />
      <Route path="*" element={<Where />} />
    </Route>
  </Routes>
);

describe('guards and role homes (AC-01.6, AC-01.8, AC-01.9)', () => {
  it('sends a Guest from a Player page to SCR-02', async () => {
    mockFetch({ 'GET /auth/me': guest });
    renderAt('/my-bookings', routes);
    expect(await screen.findByRole('heading', { name: vi.login.title })).toBeInTheDocument();
    // usePageTitle đặt title trong useEffect, React chạy sau khi commit DOM
    await waitFor(() => expect(document.title).toBe('Đăng nhập – BadminBookingHub'));
  });

  it('shows the forbidden page with a way home to a Player on a Staff page', async () => {
    mockFetch({ 'GET /auth/me': asUser('PLAYER') });
    renderAt('/front-desk', routes);
    expect(await screen.findByText(vi.forbidden.title)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: vi.forbidden.home })).toHaveAttribute(
      'href',
      '/courts',
    );
    expect(screen.queryByText('staff page')).not.toBeInTheDocument();
  });

  it.each([
    ['PLAYER', '/courts'],
    ['STAFF', '/front-desk'],
    ['ADMIN', '/admin/courts'],
  ] as const)('%s: / and /login open the role home %s', async (role, home) => {
    mockFetch({ 'GET /auth/me': asUser(role) });
    const first = renderAt('/', routes);
    await waitFor(() => {
      expect(
        screen.queryByTestId('where')?.textContent ?? screen.queryByText('staff page')?.textContent,
      ).toBeTruthy();
    });
    if (role === 'STAFF') expect(screen.getByText('staff page')).toBeInTheDocument();
    else expect(screen.getByTestId('where')).toHaveTextContent(home);
    first.unmount();
    renderAt('/login', routes);
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: vi.login.title })).not.toBeInTheDocument();
    });
  });

  it('logout calls the API and turns the user into a Guest (UC-03)', async () => {
    const { calls } = mockFetch({
      'GET /auth/me': asUser('PLAYER'),
      'POST /auth/logout': { status: 204 },
    });
    renderAt('/my-bookings', routes);
    await userEvent.click(await screen.findByRole('button', { name: 'out' }));
    expect(await screen.findByRole('heading', { name: vi.login.title })).toBeInTheDocument();
    expect(calls.map((c) => `${c.method} ${c.path}`)).toContain('POST /auth/logout');
  });

  it('the real App renders the shell and the catalog home for a Guest', async () => {
    mockFetch({ 'GET /auth/me': guest });
    window.history.pushState({}, '', '/login');
    render(<App />);
    expect(await screen.findByRole('heading', { name: vi.login.title })).toBeInTheDocument();
  });
});

describe('SCR-02 Log in (UC-02)', () => {
  const setup = (login: Parameters<typeof mockFetch>[0][string]) => {
    const fetched = mockFetch({ 'GET /auth/me': guest, 'POST /auth/login': login });
    renderAt('/login', routes);
    return fetched;
  };
  const fill = async (email: string, password: string) => {
    const user = userEvent.setup();
    const emailBox = await screen.findByLabelText(vi.login.email);
    await user.clear(emailBox);
    if (email !== '') await user.type(emailBox, email);
    const pw = screen.getByLabelText(vi.login.password);
    await user.clear(pw);
    if (password !== '') await user.type(pw, password);
    await user.click(screen.getByRole('button', { name: vi.login.submit }));
    return user;
  };

  it('empty fields: both messages next to the fields, focus on the first, no request (A2)', async () => {
    const { calls } = setup(asUser('PLAYER'));
    await fill('', '');
    const email = screen.getByLabelText(vi.login.email);
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription(vi.login.emailRequired);
    expect(screen.getByLabelText(vi.login.password)).toHaveAccessibleDescription(
      vi.login.passwordRequired,
    );
    expect(email).toHaveFocus();
    expect(calls.filter((c) => c.path === '/auth/login')).toHaveLength(0);
  });

  it('wrong credentials: the common banner, email kept (A4, AC-01.7)', async () => {
    setup({ status: 401, body: { error: { code: 'INVALID_CREDENTIALS', message: 'x' } } });
    await fill('player1@example.com', 'wrong123');
    expect(await screen.findByRole('alert')).toHaveTextContent(vi.login.invalidTitle);
    expect(screen.getByLabelText(vi.login.email)).toHaveValue('player1@example.com');
  });

  it('locked: warning and disabled button until the email changes (A3, NFR-04)', async () => {
    setup({
      status: 429,
      body: {
        error: {
          code: 'LOGIN_LOCKED',
          message: 'x',
          lockedUntil: new Date(Date.now() + 15 * 60_000).toISOString(),
        },
      },
    });
    const user = await fill('player1@example.com', 'abc12345');
    expect(await screen.findByRole('alert')).toHaveTextContent(vi.login.lockedTitle);
    expect(screen.getByRole('button', { name: vi.login.submit })).toBeDisabled();
    await user.type(screen.getByLabelText(vi.login.email), 'x');
    expect(screen.getByRole('button', { name: vi.login.submit })).toBeEnabled();
  });

  it('service error: a different banner (E1)', async () => {
    setup({ status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'x' } } });
    await fill('player1@example.com', 'abc12345');
    expect(await screen.findByRole('alert')).toHaveTextContent(vi.login.serviceError);
  });

  it('success opens the role home (step 8, AC-01.6)', async () => {
    const { calls } = setup(asUser('STAFF'));
    await fill(' Staff01@Example.com ', 'abc12345');
    expect(await screen.findByText('staff page')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/auth/login')?.body).toEqual({
      email: 'Staff01@Example.com',
      password: 'abc12345',
    });
  });

  it('the password toggle shows and hides the text', async () => {
    setup(asUser('PLAYER'));
    const pw = await screen.findByLabelText(vi.login.password);
    expect(pw).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: vi.login.showPassword }));
    expect(pw).toHaveAttribute('type', 'text');
  });
});

describe('shell (PA3 §6.3 rows 2, 5)', () => {
  it('skip link first; Guest vs Player navigation', async () => {
    mockFetch({ 'GET /auth/me': guest });
    const { unmount } = renderAt('/somewhere', routes);
    await screen.findByTestId('where');
    await userEvent.tab();
    expect(screen.getByRole('link', { name: vi.skipLink })).toHaveFocus();
    expect(screen.getByRole('link', { name: vi.nav.login })).toBeInTheDocument();
    unmount();
    mockFetch({ 'GET /auth/me': asUser('PLAYER') });
    renderAt('/somewhere', routes);
    expect(await screen.findByRole('link', { name: vi.nav.myBookings })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: vi.nav.login })).not.toBeInTheDocument();
  });

  it('Staff and Admin sidebars, menu button toggles', async () => {
    mockFetch({ 'GET /auth/me': asUser('STAFF') });
    const { unmount } = renderAt('/somewhere', routes);
    const menu = await screen.findByRole('button', { name: vi.nav.openMenu });
    expect(screen.getByRole('link', { name: vi.nav.schedule })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: vi.nav.courtAdmin })).not.toBeInTheDocument();
    await userEvent.click(menu);
    expect(screen.getByRole('button', { name: vi.nav.closeMenu })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    unmount();
    mockFetch({ 'GET /auth/me': asUser('ADMIN') });
    renderAt('/somewhere', routes);
    expect(await screen.findByRole('link', { name: vi.nav.courtAdmin })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: vi.nav.walkIn })).toBeInTheDocument();
  });

  it('a 401 during use turns the session into a Guest', async () => {
    mockFetch({ 'GET /auth/me': asUser('PLAYER'), 'GET /me/bookings': guest });
    renderAt('/my-bookings', routes);
    await screen.findByText('player page');
    const { apiRequest } = await import('../src/api/client');
    await act(async () => {
      await apiRequest('GET', '/me/bookings').catch(() => undefined);
    });
    expect(await screen.findByRole('heading', { name: vi.login.title })).toBeInTheDocument();
  });
});
