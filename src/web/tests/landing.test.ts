/** Spec 20 S20-2 and S20-3: the landing page's facts and their refresh from the public API. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi as vitest } from 'vitest';
import type { CatalogCourt, PublicPolicy } from '../src/api/player';
import { applyFacts, courtFacts, policyFacts } from '../src/landing/facts';
import { refreshLandingFacts } from '../src/landing/refresh';
import { mockFetch } from './support';

afterEach(() => {
  vitest.unstubAllGlobals();
});

const court = (overrides: Partial<CatalogCourt> = {}): CatalogCourt => ({
  id: 'c1',
  name: 'Sân 01',
  location: 'Khu A',
  capacity: 4,
  surfaceType: 'PVC',
  // Court.create defaults (spec 06): OpeningHours.DEFAULT and PriceList.defaultFor.
  openTime: '05:00',
  closeTime: '23:00',
  rates: { normal: 80_000, peak: 120_000, weekend: 120_000 },
  ...overrides,
});

// The policy defaults of spec 05 (advance window 14 days, 60-minute minimum, 6-hour deadline).
const policy: PublicPolicy = {
  now: '2026-12-14T03:00:00.000Z',
  today: '2026-12-14',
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
};

/** The landing page as Vite builds it from src/web/index.html. */
function landingDocument(): Document {
  const html = readFileSync(resolve(import.meta.dirname, '../index.html'), 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

const shown = (doc: ParentNode, fact: string): string[] =>
  [...doc.querySelectorAll(`[data-fact="${fact}"]`)].map((el) => el.textContent.trim());

describe('courtFacts (S20-2)', () => {
  it('takes the lowest rate of each band and the widest opening hours over the Active courts', () => {
    const facts = courtFacts([
      court({
        rates: { normal: 90_000, peak: 130_000, weekend: 110_000 },
        openTime: '06:00',
        closeTime: '22:00',
      }),
      court({
        id: 'c2',
        rates: { normal: 70_000, peak: 140_000, weekend: 125_000 },
        openTime: '05:30',
        closeTime: '21:00',
      }),
    ]);
    expect(facts).toEqual({
      'rate-from': '70.000 VND',
      'rate-normal': '70.000 VND',
      'rate-peak': '130.000 VND',
      'rate-weekend': '110.000 VND',
      hours: '05:30–22:00',
      'open-time': '05:30',
      'close-time': '22:00',
    });
  });

  it('says nothing when no court is Active, so the shipped values stay', () => {
    expect(courtFacts([])).toEqual({});
  });
});

describe('policyFacts (S20-2)', () => {
  it('shows the advance window, the shortest booking and the free-cancellation deadline', () => {
    expect(
      policyFacts({
        ...policy,
        advanceWindowDays: 7,
        minDurationMinutes: 90,
        cancellationDeadlineMinutes: 120,
      }),
    ).toEqual({
      'advance-days': '7 ngày',
      'min-duration': '1 giờ 30 phút',
      'cancel-deadline': '2 giờ',
    });
  });
});

describe('the shipped landing page (S20-2)', () => {
  it('ships exactly the text the system defaults produce, for every marked fact', () => {
    const doc = landingDocument();
    const facts = { ...courtFacts([court()]), ...policyFacts(policy) };
    const marked = new Set(
      [...doc.querySelectorAll<HTMLElement>('[data-fact]')].map((el) => el.dataset.fact),
    );
    expect([...marked].sort()).toEqual(Object.keys(facts).sort());
    for (const [name, value] of Object.entries(facts)) {
      for (const text of shown(doc, name)) expect(text, name).toBe(value);
    }
  });

  it('links every booking action to the availability screen and sign-in to the login screen', () => {
    const doc = landingDocument();
    const book = [...doc.querySelectorAll('a')].filter((a) => a.textContent.trim() === 'Đặt sân');
    expect(book.length).toBeGreaterThanOrEqual(3);
    for (const a of book) expect(a.getAttribute('href')).toBe('/availability');
    const login = [...doc.querySelectorAll('a')].filter(
      (a) => a.textContent.trim() === 'Đăng nhập',
    );
    for (const a of login) expect(a.getAttribute('href')).toBe('/login');
  });
});

describe('applyFacts and refreshLandingFacts (S20-3)', () => {
  it('replaces the marked text and leaves facts it does not know', () => {
    document.body.innerHTML =
      '<span data-fact="rate-normal">80.000 VND</span><span data-fact="hours">05:00–23:00</span>';
    applyFacts(document, { 'rate-normal': '95.000 VND' });
    expect(shown(document, 'rate-normal')).toEqual(['95.000 VND']);
    expect(shown(document, 'hours')).toEqual(['05:00–23:00']);
  });

  it('loads the courts and the policy from the public API', async () => {
    document.body.innerHTML =
      '<b data-fact="rate-from">80.000 VND</b><b data-fact="advance-days">14 ngày</b>';
    const { calls } = mockFetch({
      'GET /courts': {
        status: 200,
        body: { courts: [court({ rates: { normal: 60_000, peak: 100_000, weekend: 90_000 } })] },
      },
      'GET /booking-policy': {
        status: 200,
        body: { policy: { ...policy, advanceWindowDays: 21 } },
      },
    });
    await refreshLandingFacts(document);
    expect(calls.map((c) => `${c.method} ${c.path}`).sort()).toEqual([
      'GET /booking-policy',
      'GET /courts',
    ]);
    expect(shown(document, 'rate-from')).toEqual(['60.000 VND']);
    expect(shown(document, 'advance-days')).toEqual(['21 ngày']);
  });

  it('keeps the shipped values of a request that fails and still applies the other one', async () => {
    document.body.innerHTML =
      '<b data-fact="rate-from">80.000 VND</b><b data-fact="advance-days">14 ngày</b>';
    mockFetch({
      'GET /courts': { status: 500, body: { error: { code: 'INTERNAL', message: 'x' } } },
      'GET /booking-policy': {
        status: 200,
        body: { policy: { ...policy, advanceWindowDays: 10 } },
      },
    });
    await refreshLandingFacts(document);
    expect(shown(document, 'rate-from')).toEqual(['80.000 VND']);
    expect(shown(document, 'advance-days')).toEqual(['10 ngày']);
  });
});
