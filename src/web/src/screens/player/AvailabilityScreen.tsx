import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../api/client';
import {
  playerApi,
  type AvailabilityView,
  type CatalogCourt,
  type PublicPolicy,
  type Quote,
} from '../../api/player';
import { useSession } from '../../app/session';
import { Banner } from '../../components/Banner';
import { Icon } from '../../components/Icon';
import { usePageTitle } from '../../components/usePageTitle';
import { usePolling } from '../../components/usePolling';
import {
  addDays,
  formatDate,
  formatDuration,
  formatVnd,
  fromMinutes,
  mondayOf,
  toMinutes,
  weekdayOf,
} from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { venueClock } from './venueClock';

interface Selection {
  readonly courtId: string;
  readonly from: number;
  readonly to: number;
}

type QuoteState =
  | { readonly kind: 'none' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'ok'; readonly quote: Quote }
  | { readonly kind: 'error'; readonly message: string };

const STATUS_TEXT = {
  AVAILABLE: vi.calendar.available,
  BOOKED: vi.calendar.booked,
  CLOSED: vi.calendar.closed,
} as const;

/** SCR-04 Availability Calendar (UC-05, UC-06 steps 1 – 6), polled every 2 s (ADR-005). */
export function AvailabilityScreen() {
  const t = vi.calendar;
  usePageTitle(t.title);
  const { user } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [policy, setPolicy] = useState<PublicPolicy | null>(null);
  // Surface and area under each court name come from the catalog; without it only the hours show.
  const [catalog, setCatalog] = useState<ReadonlyMap<string, CatalogCourt>>(new Map());
  const [grid, setGrid] = useState<AvailabilityView | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const location = useLocation();
  // SCR-05 sends the Player back here with the conflict message (UC-06 A3).
  const [announcement, setAnnouncement] = useState(
    () => (location.state as { message?: string } | null)?.message ?? '',
  );
  const [quoted, setQuoted] = useState<{ key: string; state: QuoteState }>({
    key: '',
    state: { kind: 'none' },
  });
  const [activeCourt, setActiveCourt] = useState<string | null>(params.get('court'));

  useEffect(() => {
    playerApi.policy().then(
      ({ policy: p }) => {
        setPolicy(p);
      },
      () => {
        setLoadError(true);
      },
    );
    playerApi.courts().then(
      ({ courts }) => {
        setCatalog(new Map(courts.map((c) => [c.id, c])));
      },
      () => undefined,
    );
  }, []);

  const clock = useMemo(() => (policy === null ? null : venueClock(policy)), [policy]);
  const date = params.get('date') ?? policy?.today ?? null;

  const selectionRef = useRef<Selection | null>(null);
  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  const load = useCallback(async () => {
    if (date === null) return;
    try {
      const view = await playerApi.availability(date);
      setGrid(view);
      setLoadError(false);
      // A selected slot taken by someone else: clear and announce (row 12, AC-04.3).
      const current = selectionRef.current;
      if (current !== null) {
        const slots =
          view.courts
            .find((c) => c.id === current.courtId)
            ?.slots.slice(current.from, current.to + 1) ?? [];
        if (slots.length === 0 || slots.some((slot) => slot.status !== 'AVAILABLE')) {
          selectionRef.current = null;
          setSelection(null);
          setAnnouncement(vi.calendar.slotTaken);
        }
      }
    } catch {
      setGrid(null);
      setLoadError(true);
    }
  }, [date]);

  usePolling(load, 2000);

  const today = clock?.().date ?? policy?.today ?? '';
  const lastDay = policy === null ? '' : addDays(policy.today, policy.advanceWindowDays);
  const bookable = date !== null && date >= today && date <= lastDay;

  const selectable = (status: string, start: string): boolean => {
    if (!bookable || status !== 'AVAILABLE' || clock === null || policy === null) return false;
    const now = clock();
    return date !== now.date || toMinutes(start) >= now.minutes + policy.leadTimeMinutes;
  };

  const court = grid?.courts.find((c) => c.id === selection?.courtId);
  const chosen =
    selection === null || court === undefined
      ? null
      : {
          courtId: court.id,
          courtName: court.name,
          startTime: court.slots[selection.from]?.start ?? '',
          endTime: court.slots[selection.to]?.end ?? '',
          slots: selection.to - selection.from + 1,
        };
  const ready = chosen !== null && chosen.slots >= 2 && date !== null;
  /**
   * D-41: SCR-03 and SCR-04 stay public, so Staff and Admin may read them, but they never book
   * online (UC-06 is the Player's). Their selection goes to the front desk: the walk-in form for
   * today (UC-15, today only), otherwise the schedule of that day.
   */
  const frontDesk = user?.role === 'STAFF' || user?.role === 'ADMIN';
  const isToday = date !== null && policy !== null && date === policy.today;
  const selectionKey = ready
    ? `${chosen.courtId}|${date}|${chosen.startTime}|${chosen.endTime}`
    : '';

  // Tạm tính for a Player: the server quote, kept per selection (D-30).
  const wantsQuote = selectionKey !== '' && user?.role === 'PLAYER';
  useEffect(() => {
    if (!wantsQuote) return;
    const [courtId = '', d = '', startTime = '', endTime = ''] = selectionKey.split('|');
    let active = true;
    playerApi.quote({ courtId, date: d, startTime, endTime }).then(
      ({ quote: q }) => {
        if (active) setQuoted({ key: selectionKey, state: { kind: 'ok', quote: q } });
      },
      (error: unknown) => {
        if (active) {
          setQuoted({
            key: selectionKey,
            state: {
              kind: 'error',
              message: error instanceof ApiError ? error.message : vi.network,
            },
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [selectionKey, wantsQuote]);
  const quote: QuoteState = !wantsQuote
    ? { kind: 'none' }
    : quoted.key === selectionKey
      ? quoted.state
      : { kind: 'loading' };

  const pick = (courtId: string, index: number) => {
    setAnnouncement('');
    setHint(null);
    const slots = grid?.courts.find((c) => c.id === courtId)?.slots ?? [];
    if (selection === null || selection.courtId !== courtId || selection.from !== selection.to) {
      setSelection({ courtId, from: index, to: index });
      return;
    }
    if (index === selection.from) {
      setSelection(null);
      return;
    }
    if (index < selection.from) {
      setSelection({ courtId, from: index, to: index });
      return;
    }
    const range = slots.slice(selection.from, index + 1);
    // The start slot already passed the lead-time check; every slot of the range must be free.
    if (bookable && range.every((s) => s.status === 'AVAILABLE')) {
      setSelection({ courtId, from: selection.from, to: index });
    } else {
      setHint(t.rangeBlocked);
    }
  };

  const changeDate = (next: string) => {
    setSelection(null);
    setHint(null);
    const p = new URLSearchParams(params);
    p.set('date', next);
    setParams(p, { replace: true });
  };

  const onSlotKey = (event: KeyboardEvent<HTMLButtonElement>, row: number, col: number) => {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
    };
    const move = moves[event.key];
    if (move === undefined) return;
    event.preventDefault();
    const target = document.querySelector<HTMLElement>(
      `[data-slot="${String(row + move[0])}-${String(col + move[1])}"]`,
    );
    target?.focus();
  };

  const onContinue = () => {
    if (!ready) return;
    if (frontDesk) {
      if (!isToday) {
        void navigate(`/front-desk?date=${date}`);
        return;
      }
      const walkIn = new URLSearchParams({
        court: chosen.courtId,
        start: chosen.startTime,
        minutes: String(chosen.slots * 30),
      });
      void navigate(`/front-desk/walk-in?${walkIn.toString()}`);
      return;
    }
    if (user?.role !== 'PLAYER') {
      void navigate('/login');
      return;
    }
    if (quote.kind !== 'ok') return;
    const q = new URLSearchParams({
      court: chosen.courtId,
      date,
      start: chosen.startTime,
      end: chosen.endTime,
    });
    void navigate(`/book?${q.toString()}`);
  };

  const monday = date === null ? null : mondayOf(date);
  const week = monday === null ? [] : Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const tabCourt = activeCourt ?? grid?.courts[0]?.id ?? null;
  const layout = grid === null || policy === null ? null : timeline(grid, policy, date);
  const facts = (id: string) => catalog.get(id);

  return (
    <section className="page wide availability">
      <header className="availability-head">
        <div>
          <h1>
            {date === null ? (
              <>
                <span className="visually-hidden">{t.title}</span>
                <span className="skeleton-title" aria-hidden="true" />
              </>
            ) : (
              <>
                <span className="visually-hidden">{`${t.title}: `}</span>
                <LongDate date={date} />
              </>
            )}
          </h1>
          {policy !== null && (
            <p className="availability-meta">
              {t.today} <ShortWeekday date={today} /> {dayMonth(today)} · {t.bookableUntil}{' '}
              {dayMonth(lastDay)}
              {!bookable && ` · ${t.outsideWindow}`}
            </p>
          )}
          {policy === null && <span className="skeleton-line" aria-hidden="true" />}
        </div>
        {date !== null && (
          <div className="week-strip">
            <button
              type="button"
              className="week-step"
              aria-label={t.prevWeek}
              onClick={() => {
                changeDate(addDays(date, -7));
              }}
            >
              <Icon name="chevronLeft" size={24} />
            </button>
            <ul>
              {week.map((d) => {
                const outside = policy !== null && (d < today || d > lastDay);
                return (
                  <li key={d}>
                    <button
                      type="button"
                      className={`day${d === date ? ' current' : ''}${d === today ? ' today' : ''}${outside ? ' outside' : ''}`}
                      aria-pressed={d === date}
                      aria-label={`${formatDate(d)}${outside ? ` (${t.outsideWindow})` : ''}`}
                      onClick={() => {
                        changeDate(d);
                      }}
                    >
                      <span>{t.weekdays[weekdayOf(d)]}</span>
                      <strong>{d.slice(8, 10)}</strong>
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="week-step"
              aria-label={t.nextWeek}
              onClick={() => {
                changeDate(addDays(date, 7));
              }}
            >
              <Icon name="chevronRight" size={24} />
            </button>
          </div>
        )}
        {date === null && (
          <div className="skeleton-days" aria-hidden="true">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} />
            ))}
          </div>
        )}
      </header>
      <div className="visually-hidden" aria-live="polite">
        {announcement}
      </div>
      {announcement !== '' && <Banner kind="warning" title={announcement} />}

      {!loadError && grid !== null && grid.courts.length > 1 && (
        <div className="court-tabs" role="tablist" aria-label={t.courtTabs}>
          {grid.courts.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.id === tabCourt}
              onClick={() => {
                setActiveCourt(c.id);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      {grid !== null &&
        grid.courts
          .filter((c) => c.id === tabCourt)
          .map((c) => (
            <p key={c.id} className="tab-meta">
              <CourtMeta court={c} facts={facts(c.id)} withLocation />
            </p>
          ))}

      {grid !== null && (
        <div className="legend-row">
          <ul className="legend" aria-label={t.legend}>
            <li>
              <span className="slot-swatch available" aria-hidden="true" /> {t.available}
            </li>
            <li>
              <span className="slot-swatch booked" aria-hidden="true">
                <Icon name="x" size={16} />
              </span>{' '}
              {t.booked}
            </li>
            <li>
              <span className="slot-swatch closed" aria-hidden="true" /> {t.closed}
            </li>
            <li>
              <span className="slot-swatch selected" aria-hidden="true">
                <Icon name="check" size={16} />
              </span>{' '}
              {t.selected}
            </li>
          </ul>
          <p className="auto-refresh">
            <Icon name="clock" />
            {t.autoRefresh}
          </p>
        </div>
      )}

      {loadError && <Banner kind="error" title={t.loadError} />}
      {!loadError && grid === null && (
        <>
          <div className="skeleton" aria-hidden="true">
            <span className="skeleton-bar" />
            <div className="skeleton-slots">
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} />
              ))}
            </div>
          </div>
          <p className="loading-line" role="status">
            <Icon name="clock" size={18} />
            {vi.loading}
          </p>
        </>
      )}
      {!loadError && grid !== null && grid.courts.length === 0 && <p>{t.empty}</p>}
      {!loadError && grid !== null && layout !== null && grid.courts.length > 0 && (
        <div className="calendar" style={{ '--cols': layout.columns } as CSSProperties}>
          {layout.peak !== null && (
            <div
              className="peak-band"
              aria-hidden="true"
              style={{ '--from': layout.peak.from, '--len': layout.peak.len } as CSSProperties}
            >
              {t.peakBand(layout.peak.start, layout.peak.end)}
            </div>
          )}
          <div className="hours" aria-hidden="true">
            {layout.hours.map((h) => (
              <span key={h.label} style={{ gridColumn: `${String(h.col + 1)} / span 2` }}>
                {h.label}
              </span>
            ))}
          </div>
          {grid.courts.map((c, row) => {
            const offset = layout.offsetOf(c.slots[0]?.start ?? '');
            const picked = selection?.courtId === c.id ? selection : null;
            return (
              <div
                key={c.id}
                className={`court-row${c.id === tabCourt ? ' active' : ''}`}
                role="group"
                aria-label={`${c.name} · ${c.openTime}–${c.closeTime}`}
              >
                <div className="court-head" aria-hidden="true">
                  <p className="court-name">{c.name}</p>
                  <p className="court-meta">
                    <CourtMeta court={c} facts={facts(c.id)} />
                  </p>
                </div>
                <div className="slots">
                  {bookedRuns(c.slots).map((r) => (
                    <span
                      key={r.from}
                      className="run"
                      aria-hidden="true"
                      style={{
                        gridColumn: `${String(offset + r.from + 1)} / span ${String(r.len)}`,
                      }}
                    >
                      {r.len >= 3 && t.booked}
                    </span>
                  ))}
                  {picked !== null && (
                    <span
                      className="pick"
                      aria-hidden="true"
                      style={{
                        gridColumn: `${String(offset + picked.from + 1)} / span ${String(picked.to - picked.from + 1)}`,
                      }}
                    >
                      {picked.to - picked.from >= 2 && (
                        <>
                          <strong>{c.slots[picked.from]?.start}</strong>
                          <strong>{c.slots[picked.to]?.end}</strong>
                        </>
                      )}
                      <Icon name="check" size={16} />
                    </span>
                  )}
                  {layout.groups(c.slots).map((g) => (
                    <div key={g.key} className={`slot-group${g.peak ? ' peak' : ''}`}>
                      {g.peak && layout.peak !== null && (
                        <p className="peak-label" aria-hidden="true">
                          {t.peakBand(layout.peak.start, layout.peak.end)}
                          {facts(c.id) !== undefined &&
                            ` · ${formatVnd(facts(c.id)?.rates.peak ?? 0)}${vi.catalog.perHour}`}
                        </p>
                      )}
                      {g.indexes.map((col) => {
                        const s = c.slots[col];
                        if (s === undefined) return null;
                        const isSelected =
                          picked !== null && col >= picked.from && col <= picked.to;
                        const canPick =
                          selectable(s.status, s.start) ||
                          (picked !== null &&
                            picked.from === picked.to &&
                            col > picked.from &&
                            s.status === 'AVAILABLE' &&
                            bookable);
                        const word = isSelected ? t.selected : STATUS_TEXT[s.status];
                        const shown = !isSelected
                          ? word
                          : picked.from !== picked.to && col === picked.from
                            ? t.selStart
                            : picked.from !== picked.to && col === picked.to
                              ? t.selEnd(s.end)
                              : word;
                        return (
                          <button
                            key={s.start}
                            type="button"
                            data-slot={`${String(row)}-${String(col)}`}
                            className={`slot ${s.status.toLowerCase()}${isSelected ? ' selected' : ''}`}
                            style={{ gridColumn: String(offset + col + 1) }}
                            aria-pressed={isSelected}
                            aria-disabled={!canPick}
                            aria-label={`${c.name} ${s.start}–${s.end} ${word}`}
                            onKeyDown={(e) => {
                              onSlotKey(e, row, col);
                            }}
                            onClick={() => {
                              if (canPick) pick(c.id, col);
                            }}
                          >
                            <span className="slot-time">{s.start}</span>
                            <span className="slot-word">{shown}</span>
                            {isSelected && <Icon name="check" size={18} />}
                            {!isSelected && s.status === 'BOOKED' && <Icon name="x" size={16} />}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {grid !== null && (
        <aside
          className={`selection-panel${chosen === null ? ' is-empty' : ''}`}
          aria-label={t.selection}
        >
          {chosen === null ? (
            <div className="sel-when">
              <h2 className="sel-label">{t.selection}</h2>
              <p className="sel-note">{hint ?? t.nothingSelected}</p>
            </div>
          ) : (
            <>
              <h2 className="visually-hidden">{t.selection}</h2>
              <div className="sel-when">
                <p className="sel-label">
                  <span className="sel-court">{chosen.courtName}</span>
                  {date !== null && (
                    <span className="sel-date">
                      {' · '}
                      {t.weekdaysLong[weekdayOf(date)]} {dayMonth(date)}
                    </span>
                  )}
                </p>
                <p className="sel-time-row">
                  <strong className="sel-time">
                    {chosen.startTime}–{chosen.endTime}
                  </strong>{' '}
                  <span className="sel-duration">{formatDuration(chosen.slots * 30)}</span>
                </p>
              </div>
              <div className="sel-price">
                {hint !== null && <p className="field-error">{hint}</p>}
                {chosen.slots === 1 && <p className="sel-note">{t.oneSlotHint}</p>}
                {ready && user === null && <p className="sel-note">{t.loginForPrice}</p>}
                {ready && frontDesk && (
                  <p className="sel-note">{isToday ? t.frontDeskNote : t.frontDeskOtherDay}</p>
                )}
                {quote.kind === 'loading' && (
                  <p className="sel-note" role="status">
                    {vi.loading}
                  </p>
                )}
                {quote.kind === 'ok' && (
                  <>
                    <p className="sel-label">{t.estimate}</p>
                    <p className="sel-total-row">
                      <strong className="sel-total">{formatVnd(quote.quote.totalPriceVnd)}</strong>{' '}
                      <span className="sel-breakdown">{breakdownText(quote.quote)}</span>
                    </p>
                  </>
                )}
                {quote.kind === 'error' && <Banner kind="error" title={quote.message} />}
              </div>
            </>
          )}
          <button
            type="button"
            className="button-primary"
            disabled={!ready || (user?.role === 'PLAYER' && quote.kind !== 'ok')}
            onClick={onContinue}
          >
            {frontDesk
              ? isToday
                ? t.frontDeskWalkIn
                : t.frontDeskSchedule(date === null ? '' : dayMonth(date))
              : t.continue}
            <Icon name="arrowRight" size={20} />
          </button>
        </aside>
      )}
    </section>
  );
}

/** "Thứ Năm, 17/12/2026" (desktop) — the year and the comma drop below 1024 px (Penpot SCR-04). */
function LongDate({ date }: { readonly date: string }) {
  return (
    <>
      {vi.calendar.weekdaysLong[weekdayOf(date)]}
      <span className="wide-only">,</span> {dayMonth(date)}
      <span className="wide-only">/{date.slice(0, 4)}</span>
    </>
  );
}

/** "Thứ Ba" on desktop, "T3" below 1024 px. */
function ShortWeekday({ date }: { readonly date: string }) {
  const d = weekdayOf(date);
  return (
    <>
      <span className="wide-only">{vi.calendar.weekdaysLong[d]}</span>
      <span className="narrow-only">{vi.calendar.weekdays[d]}</span>
    </>
  );
}

const dayMonth = (isoDate: string): string => formatDate(isoDate).slice(0, 5);

function CourtMeta({
  court,
  facts,
  withLocation = false,
}: {
  readonly court: { readonly openTime: string; readonly closeTime: string };
  readonly facts: CatalogCourt | undefined;
  readonly withLocation?: boolean;
}) {
  const parts = [
    facts?.surfaceType,
    withLocation ? facts?.location : undefined,
    `${court.openTime}–${court.closeTime}`,
  ].filter((p): p is string => p !== undefined && p !== '');
  return <>{parts.join(' · ')}</>;
}

/** "3 × 60.000 VND, giờ cao điểm" per band of the server quote (Penpot SCR-04 summary bar). */
function breakdownText(q: Quote): string {
  return q.breakdown
    .map(
      (b) =>
        `${String(b.blocks)} × ${formatVnd(b.amountVnd / b.blocks)}, ${vi.calendar.bandWord[b.band]}`,
    )
    .join(' + ');
}

/** Runs of consecutive Booked slots, drawn as one hatched block on the timeline. */
function bookedRuns(
  slots: readonly { readonly status: string }[],
): { from: number; len: number }[] {
  const runs: { from: number; len: number }[] = [];
  slots.forEach((s, i) => {
    if (s.status !== 'BOOKED') return;
    const last = runs.at(-1);
    if (last !== undefined && last.from + last.len === i) last.len += 1;
    else runs.push({ from: i, len: 1 });
  });
  return runs;
}

/**
 * Columns shared by every court (the earliest opening to the latest closing), the hour labels, and
 * the peak band. The peak band is drawn Monday to Friday only (BR-15); its price comes from the quote.
 */
function timeline(grid: AvailabilityView, policy: PublicPolicy, date: string | null) {
  const step = policy.slotMinutes;
  const starts = grid.courts.flatMap((c) => c.slots.map((s) => toMinutes(s.start)));
  const ends = grid.courts.flatMap((c) => c.slots.map((s) => toMinutes(s.end)));
  const first = starts.length === 0 ? 0 : Math.min(...starts);
  const last = ends.length === 0 ? 0 : Math.max(...ends);
  const columns = Math.max(1, (last - first) / step);
  const hours: { label: string; col: number }[] = [];
  for (let m = Math.ceil(first / 60) * 60; m < last; m += 60) {
    hours.push({ label: fromMinutes(m), col: (m - first) / step });
  }
  const weekday = date === null ? 0 : weekdayOf(date);
  const peakFrom = Math.max(toMinutes(policy.peakStart), first);
  const peakTo = Math.min(toMinutes(policy.peakEnd), last);
  const peak =
    weekday >= 1 && weekday <= 5 && peakTo > peakFrom
      ? {
          from: (peakFrom - first) / step,
          len: (peakTo - peakFrom) / step,
          start: fromMinutes(peakFrom),
          end: fromMinutes(peakTo),
        }
      : null;
  return {
    columns,
    hours,
    peak,
    offsetOf: (start: string) => (start === '' ? 0 : (toMinutes(start) - first) / step),
    /** Slots before, inside and after the peak band: below 1024 px the peak ones sit on a panel. */
    groups: (slots: readonly { readonly start: string }[]) => {
      const groups: { key: string; peak: boolean; indexes: number[] }[] = [];
      slots.forEach((s, i) => {
        const m = toMinutes(s.start);
        const inPeak = peak !== null && m >= toMinutes(peak.start) && m < toMinutes(peak.end);
        const lastGroup = groups.at(-1);
        if (lastGroup?.peak === inPeak) lastGroup.indexes.push(i);
        else groups.push({ key: s.start, peak: inPeak, indexes: [i] });
      });
      return groups;
    },
  };
}
