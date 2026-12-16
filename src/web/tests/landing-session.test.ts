/** Spec 22 S22-3 – S22-5: the landing page for a visitor who is already signed in. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi as vitest } from 'vitest';
import { accountLinks, loadLandingSession, showSession } from '../src/landing/session';
import { asUser, guest, mockFetch } from './support';

const html = readFileSync(resolve(import.meta.dirname, '../index.html'), 'utf8');

beforeEach(() => {
  document.documentElement.innerHTML = new DOMParser().parseFromString(
    html,
    'text/html',
  ).documentElement.innerHTML;
});

afterEach(() => {
  vitest.unstubAllGlobals();
});

const hrefs = (selector: string): string[] =>
  [...document.querySelectorAll(selector)].map((a) => a.getAttribute('href') ?? '');

const player = {
  id: 'u1',
  fullName: 'Người Chơi Một',
  email: 'player1@example.com',
  role: 'PLAYER' as const,
};

describe('showSession (S22-3)', () => {
  it('replaces "Đăng nhập" and "Đăng ký" with the account chip and its initials', () => {
    showSession(document, player, () => undefined);
    const bar = document.querySelector('.bar-actions');
    expect(bar?.querySelector('a[href="/login"], a[href="/register"]')).toBeNull();
    const chip = bar?.querySelector('button.account-chip');
    expect(chip?.querySelector('.account-avatar')?.textContent).toBe('NC');
    expect(chip?.querySelector('.account-name')?.textContent).toBe('Người Chơi Một');
    expect(chip?.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens and closes the menu with the chip, Escape and a click outside', () => {
    showSession(document, player, () => undefined);
    const chip = document.querySelector<HTMLButtonElement>('.account-chip');
    const menu = document.getElementById('account-menu');
    chip?.click();
    expect(menu?.hidden).toBe(false);
    expect(chip?.getAttribute('aria-expanded')).toBe('true');
    menu?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(menu?.hidden).toBe(true);
    expect(document.activeElement).toBe(chip);
    chip?.click();
    document.querySelector('h1')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(menu?.hidden).toBe(true);
  });

  it('lists the role screens and "Đăng xuất", which calls the logout handler', () => {
    const onLogout = vitest.fn();
    showSession(document, player, onLogout);
    expect(hrefs('#account-menu a')).toEqual(['/my-bookings', '/account']);
    expect(document.querySelector('.account-who span')?.textContent).toBe('player1@example.com');
    document.querySelector<HTMLButtonElement>('.account-logout')?.click();
    expect(onLogout).toHaveBeenCalledOnce();
  });

  it('points the closing links to the role screens and drops "Tạo tài khoản"', () => {
    showSession(document, player, () => undefined);
    expect(hrefs('.closing-links nav a')).toEqual([
      '/courts',
      '/availability',
      '/my-bookings',
      '/account',
    ]);
    expect(hrefs('a[href="/login"], a[href="/register"]')).toEqual([]);
  });

  it('drops the whole "Cần tài khoản…" line from the steps band', () => {
    expect(document.querySelector('.steps-account')).not.toBeNull();
    showSession(document, player, () => undefined);
    expect(document.querySelector('.steps-account')).toBeNull();
    expect(document.body.textContent).not.toContain('Cần tài khoản');
  });

  it('writes the name as text, never as markup', () => {
    showSession(document, { ...player, fullName: '<img src=x onerror=alert(1)>' }, () => undefined);
    expect(document.querySelector('.account-chip img')).toBeNull();
  });
});

describe('accountLinks (S22-4)', () => {
  it('gives each role the first screens of its own navigation', () => {
    expect(accountLinks('STAFF').map((l) => l.href)).toEqual([
      '/front-desk',
      '/front-desk/walk-in',
    ]);
    expect(accountLinks('ADMIN').map((l) => l.href)).toEqual(['/admin/courts', '/front-desk']);
  });
});

describe('loadLandingSession (S22-5)', () => {
  it('shows the chip when GET /auth/me answers a user', async () => {
    mockFetch({ 'GET /auth/me': asUser('STAFF') });
    await loadLandingSession(document);
    expect(document.querySelector('.account-avatar')?.textContent).toBe('ND');
    expect(hrefs('#account-menu a')).toEqual(['/front-desk', '/front-desk/walk-in']);
  });

  it('leaves the page as shipped for a guest', async () => {
    mockFetch({ 'GET /auth/me': guest });
    await loadLandingSession(document);
    expect(document.querySelector('.account-chip')).toBeNull();
    expect(hrefs('.bar-actions a')).toEqual(['/login', '/register']);
  });
});
