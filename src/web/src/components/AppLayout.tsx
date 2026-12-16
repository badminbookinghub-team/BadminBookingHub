import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import type { Role } from '../api/auth';
import { useSession } from '../app/session';
import { vi } from '../i18n/vi';

interface NavItem {
  readonly to: string;
  readonly label: string;
}

const PLAYER_NAV: readonly NavItem[] = [
  { to: '/courts', label: vi.nav.courts },
  { to: '/availability', label: vi.nav.availability },
  { to: '/my-bookings', label: vi.nav.myBookings },
  { to: '/account', label: vi.nav.account },
];

const GUEST_NAV: readonly NavItem[] = [
  { to: '/courts', label: vi.nav.courts },
  { to: '/availability', label: vi.nav.availability },
  { to: '/login', label: vi.nav.login },
  { to: '/register', label: vi.nav.register },
];

const STAFF_NAV: readonly NavItem[] = [
  { to: '/front-desk', label: vi.nav.schedule },
  { to: '/front-desk/walk-in', label: vi.nav.walkIn },
];

/** The Admin sidebar also opens SCR-08 and SCR-09 (PA3 §6.1 note). */
const ADMIN_NAV: readonly NavItem[] = [
  { to: '/admin/courts', label: vi.nav.courtAdmin },
  { to: '/admin/prices', label: vi.nav.prices },
  { to: '/admin/users', label: vi.nav.users },
  { to: '/admin/policies', label: vi.nav.policies },
  ...STAFF_NAV,
];

const isBackOffice = (role: Role | undefined): boolean => role === 'STAFF' || role === 'ADMIN';

/** Shell of every screen: skip link, role navigation and the main region (PA3 §6.1, §6.3). */
export function AppLayout() {
  const { user, logout } = useSession();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const role = user?.role;

  const onLogout = () => {
    void logout().finally(() => {
      void navigate('/login');
    });
  };

  const skip = (
    <a className="skip-link" href="#main">
      {vi.skipLink}
    </a>
  );

  if (isBackOffice(role)) {
    const items = role === 'ADMIN' ? ADMIN_NAV : STAFF_NAV;
    return (
      <div className={`layout-backoffice${menuOpen ? ' menu-open' : ''}`}>
        {skip}
        <header className="backoffice-header">
          <a className="brand" href="/">
            {vi.appName}
          </a>
          <button
            type="button"
            className="menu-button"
            aria-expanded={menuOpen}
            aria-controls="sidebar"
            onClick={() => {
              setMenuOpen((open) => !open);
            }}
          >
            {menuOpen ? vi.nav.closeMenu : vi.nav.openMenu}
          </button>
        </header>
        <nav id="sidebar" className="sidebar" aria-label={vi.nav.mainMenu}>
          <ul>
            {items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end
                  onClick={() => {
                    setMenuOpen(false);
                  }}
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
          <button type="button" className="button-secondary" onClick={onLogout}>
            {vi.nav.logout}
          </button>
        </nav>
        <main id="main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    );
  }

  const items = role === 'PLAYER' ? PLAYER_NAV : GUEST_NAV;
  return (
    <div className="layout-public">
      {skip}
      <header className="public-header">
        <a className="brand" href="/">
          {vi.appName}
        </a>
        <nav className="top-nav" aria-label={vi.nav.mainMenu}>
          <ul>
            {items.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to}>{item.label}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
