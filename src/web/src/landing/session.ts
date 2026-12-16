/**
 * Spec 22 §6: a visitor who is already signed in sees an account chip on the landing page instead of
 * "Đăng nhập" and "Đăng ký" (Penpot page 02, frames "Landing – Đã đăng nhập"). The chip opens a menu
 * with the role's own screens and "Đăng xuất"; the closing links point to the same screens.
 */
import { authApi, type Role, type SessionUser } from '../api/auth';
import { initials } from '../app/initials';
import { ICON_PATHS, type IconName } from '../components/icon-paths';
import { vi } from '../i18n/vi';

export interface AccountLink {
  readonly href: string;
  readonly label: string;
  readonly icon: IconName;
}

/** The screens a role starts from: the same as the first items of its app navigation. */
export function accountLinks(role: Role): readonly AccountLink[] {
  switch (role) {
    case 'PLAYER':
      return [
        { href: '/my-bookings', label: vi.nav.myBookings, icon: 'receipt' },
        { href: '/account', label: vi.nav.account, icon: 'user' },
      ];
    case 'STAFF':
      return [
        { href: '/front-desk', label: vi.nav.schedule, icon: 'calendar' },
        { href: '/front-desk/walk-in', label: vi.nav.walkIn, icon: 'walk' },
      ];
    case 'ADMIN':
      return [
        { href: '/admin/courts', label: vi.nav.courtAdmin, icon: 'court' },
        { href: '/front-desk', label: vi.nav.schedule, icon: 'calendar' },
      ];
  }
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** A decorative line icon (aria-hidden): every icon sits next to its text. */
function icon(doc: Document, name: IconName, size: number): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of [
    ['viewBox', '0 0 24 24'],
    ['width', String(size)],
    ['height', String(size)],
    ['fill', 'none'],
    ['stroke', 'currentColor'],
    ['stroke-width', '1.75'],
    ['stroke-linecap', 'round'],
    ['stroke-linejoin', 'round'],
    ['aria-hidden', 'true'],
    ['focusable', 'false'],
  ] as const) {
    svg.setAttribute(key, value);
  }
  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICON_PATHS[name]);
  svg.append(path);
  return svg;
}

function el<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className !== '') node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Replaces the sign-in actions with the account chip and its menu, and the closing links to
 * /login and /register with the role's screens. User data is written as text, never as markup.
 */
export function showSession(doc: Document, user: SessionUser, onLogout: () => void): void {
  const name = user.fullName ?? user.email ?? '';
  const links = accountLinks(user.role);

  const actions = doc.querySelector('.bar-actions');
  if (actions !== null) {
    const wrap = el(doc, 'div', 'account');
    const chip = el(doc, 'button', 'account-chip');
    chip.type = 'button';
    chip.setAttribute('aria-expanded', 'false');
    chip.setAttribute('aria-controls', 'account-menu');
    chip.setAttribute('aria-label', `${vi.landingAccount.menu}: ${name}`);
    const avatar = el(doc, 'span', 'account-avatar', initials(user.fullName));
    avatar.setAttribute('aria-hidden', 'true');
    chip.append(avatar, el(doc, 'span', 'account-name', name), icon(doc, 'chevronDown', 16));

    const menu = el(doc, 'div', 'account-menu');
    menu.id = 'account-menu';
    menu.hidden = true;
    const who = el(doc, 'p', 'account-who');
    who.append(el(doc, 'strong', '', name), el(doc, 'span', '', user.email ?? ''));
    const list = el(doc, 'ul', '');
    for (const link of links) {
      const item = el(doc, 'li', '');
      const a = el(doc, 'a', '');
      a.href = link.href;
      a.append(icon(doc, link.icon, 20), link.label);
      item.append(a);
      list.append(item);
    }
    const logout = el(doc, 'button', 'account-logout');
    logout.type = 'button';
    logout.append(icon(doc, 'logout', 20), vi.nav.logout);
    logout.addEventListener('click', onLogout);
    menu.append(who, list, logout);

    const setOpen = (open: boolean) => {
      menu.hidden = !open;
      chip.setAttribute('aria-expanded', String(open));
    };
    const isOpen = () => chip.getAttribute('aria-expanded') === 'true';
    chip.addEventListener('click', () => {
      setOpen(!isOpen());
    });
    wrap.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen()) {
        setOpen(false);
        chip.focus();
      }
    });
    doc.addEventListener('click', (event) => {
      if (!wrap.contains(event.target as Node)) setOpen(false);
    });

    wrap.append(chip, menu);
    actions.replaceChildren(wrap);
  }

  for (const nav of doc.querySelectorAll('.closing-links nav')) {
    const signIn = [...nav.querySelectorAll('a[href="/login"], a[href="/register"]')];
    signIn.forEach((a, i) => {
      const link = links[i];
      if (link === undefined) {
        a.remove();
        return;
      }
      a.setAttribute('href', link.href);
      a.textContent = link.label;
    });
  }
  // "Landing – Đã đăng nhập – 1440" ends the steps band at the figures: the sentence "Cần tài
  // khoản để đặt sân…" and its button have nothing to say to someone who is already signed in.
  doc.querySelector('.steps-account')?.remove();
}

/** Asks GET /auth/me; a guest (401) or a failed request leaves the page as shipped. */
export async function loadLandingSession(doc: Document): Promise<void> {
  let user: SessionUser;
  try {
    ({ user } = await authApi.me());
  } catch {
    return;
  }
  showSession(doc, user, () => {
    void authApi.logout().finally(() => {
      doc.location.reload();
    });
  });
}
