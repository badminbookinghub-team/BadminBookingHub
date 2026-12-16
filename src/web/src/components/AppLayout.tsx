import { Fragment, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import type { Role } from '../api/auth';
import { initials } from '../app/initials';
import { useSession } from '../app/session';
import { vi } from '../i18n/vi';
import { Icon, type IconName } from './Icon';

interface NavItem {
  readonly to: string;
  readonly label: string;
  readonly icon: IconName;
  /** The bottom-nav label below 768 px, when the full one does not fit (Penpot page 03). */
  readonly short?: string;
  /** Sign-in and registration: buttons at the right of the desktop header, tabs on mobile. */
  readonly auth?: 'secondary' | 'primary';
}

const PLAYER_NAV: readonly NavItem[] = [
  { to: '/courts', label: vi.nav.courts, icon: 'list', short: vi.nav.courtsShort },
  { to: '/availability', label: vi.nav.availability, icon: 'calendar' },
  { to: '/my-bookings', label: vi.nav.myBookings, icon: 'receipt', short: vi.nav.myBookingsShort },
  { to: '/account', label: vi.nav.account, icon: 'user' },
];

const GUEST_NAV: readonly NavItem[] = [
  { to: '/courts', label: vi.nav.courts, icon: 'list' },
  { to: '/availability', label: vi.nav.availability, icon: 'calendar' },
  { to: '/login', label: vi.nav.login, icon: 'user', auth: 'secondary' },
  { to: '/register', label: vi.nav.register, icon: 'plus', auth: 'primary' },
];

const STAFF_NAV: readonly NavItem[] = [
  { to: '/front-desk', label: vi.nav.schedule, icon: 'calendar' },
  { to: '/front-desk/walk-in', label: vi.nav.walkIn, icon: 'walk' },
];

/** The Admin sidebar also opens SCR-08 and SCR-09 (PA3 §6.1 note), above a "Quản trị" group (Penpot page 06). */
const ADMIN_NAV: readonly NavItem[] = [
  { to: '/admin/courts', label: vi.nav.courtAdmin, icon: 'court' },
  { to: '/admin/prices', label: vi.nav.prices, icon: 'tag' },
  { to: '/admin/users', label: vi.nav.users, icon: 'users' },
  { to: '/admin/policies', label: vi.nav.policies, icon: 'sliders' },
];

const ROLE_LABEL: Readonly<Record<Role, string>> = {
  PLAYER: 'Người chơi',
  STAFF: 'Nhân viên',
  ADMIN: 'Quản trị viên',
};

/** The brand: the lime court mark and the name; it goes back to the landing page (a full page load). */
function Brand() {
  return (
    <a className="brand" href="/">
      <span className="brand-mark">
        <Icon name="court" size={18} />
      </span>
      {vi.appName}
    </a>
  );
}

/** SCR-01 and SCR-02 draw their own frame (Penpot): the header gives way to it (spec 22 §4). */
const authClass = (pathname: string): string =>
  pathname === '/login'
    ? ' is-auth is-auth-login'
    : pathname === '/register'
      ? ' is-auth is-auth-register'
      : '';

/** SCR-05 continues the SCR-04 flow, so "Lịch trống" stays marked there (Penpot page 04). */
const flowOf = (pathname: string): string | null => (pathname === '/book' ? '/availability' : null);

const isBackOffice = (role: Role | undefined): boolean => role === 'STAFF' || role === 'ADMIN';

/** Shell of every screen: skip link, role navigation and the main region (PA3 §6.1, §6.3). */
export function AppLayout() {
  const { user, logout } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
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
    const groups: readonly { readonly label?: string; readonly items: readonly NavItem[] }[] =
      role === 'ADMIN'
        ? [{ items: STAFF_NAV }, { label: vi.nav.adminGroup, items: ADMIN_NAV }]
        : [{ items: STAFF_NAV }];
    return (
      <div className={`layout-backoffice${menuOpen ? ' menu-open' : ''}`}>
        {skip}
        <header className="backoffice-header">
          <Brand />
          <button
            type="button"
            className="menu-button"
            aria-expanded={menuOpen}
            aria-controls="sidebar"
            onClick={() => {
              setMenuOpen((open) => !open);
            }}
          >
            <Icon name={menuOpen ? 'x' : 'menu'} />
            {menuOpen ? vi.nav.closeMenu : vi.nav.openMenu}
          </button>
        </header>
        <nav id="sidebar" className="sidebar" aria-label={vi.nav.mainMenu}>
          <div className="sidebar-top">
            <Brand />
            {groups.map((group) => (
              <Fragment key={group.label ?? 'front-desk'}>
                {group.label !== undefined && <p className="sidebar-group">{group.label}</p>}
                <ul>
                  {group.items.map((item) => (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end
                        onClick={() => {
                          setMenuOpen(false);
                        }}
                      >
                        <Icon name={item.icon} />
                        {item.label}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </Fragment>
            ))}
          </div>
          <div className="sidebar-user">
            {role !== undefined && (
              <p>
                <strong>{user?.fullName ?? user?.email}</strong>
                <span>{ROLE_LABEL[role]}</span>
              </p>
            )}
            <button type="button" className="button-ghost" onClick={onLogout}>
              <Icon name="logout" />
              {vi.nav.logout}
            </button>
          </div>
        </nav>
        <main id="main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    );
  }

  const items = role === 'PLAYER' ? PLAYER_NAV : GUEST_NAV;
  return (
    <div className={`layout-public${authClass(pathname)}`}>
      {skip}
      <header className="public-header">
        <Brand />
        <nav className="top-nav" aria-label={vi.nav.mainMenu}>
          <ul>
            {items.map((item) => (
              <li key={item.to} {...(item.auth === undefined ? {} : { className: 'nav-auth' })}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    [
                      item.auth === undefined ? '' : `nav-${item.auth}`,
                      isActive || item.to === flowOf(pathname) ? 'active' : '',
                    ]
                      .filter((c) => c !== '')
                      .join(' ')
                  }
                  {...(item.short === undefined ? {} : { 'aria-label': item.label })}
                >
                  <Icon name={item.icon} />
                  <span className="nav-label">{item.label}</span>
                  {item.short !== undefined && (
                    <span className="nav-short" aria-hidden="true">
                      {item.short}
                    </span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {role === 'PLAYER' && (
          <p className="user-chip">
            <span className="avatar" aria-hidden="true">
              {initials(user?.fullName ?? null)}
            </span>
            {user?.fullName ?? user?.email}
          </p>
        )}
      </header>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
