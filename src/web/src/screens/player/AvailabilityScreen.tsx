import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../api/client';
import { playerApi, type AvailabilityView, type PublicPolicy, type Quote } from '../../api/player';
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

  return (
    <section className="page wide">
      <h1>{t.title}</h1>
      <div className="visually-hidden" aria-live="polite">
        {announcement}
      </div>
      {announcement !== '' && <Banner kind="warning" title={announcement} />}

      {date !== null && (
        <div className="week-strip">
          <button
            type="button"
            className="button-secondary"
            aria-label={t.prevWeek}
            onClick={() => {
              changeDate(addDays(date, -7));
            }}
          >
            <Icon name="chevronLeft" />
          </button>
          <ul>
            {week.map((d) => {
              const outside = policy !== null && (d < today || d > lastDay);
              return (
                <li key={d}>
                  <button
                    type="button"
                    className={`day${d === date ? ' current' : ''}${outside ? ' outside' : ''}`}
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
            className="button-secondary"
            aria-label={t.nextWeek}
            onClick={() => {
              changeDate(addDays(date, 7));
            }}
          >
            <Icon name="chevronRight" />
          </button>
        </div>
      )}
      {date !== null && (
        <p className="date-display">
          {formatDate(date)}
          {policy !== null && !bookable && ` · ${t.outsideWindow}`}
        </p>
      )}

      <ul className="legend" aria-label={t.legend}>
        <li>
          <span className="slot-swatch available" aria-hidden="true" /> {t.available}
        </li>
        <li>
          <span className="slot-swatch booked" aria-hidden="true">
            <Icon name="x" size={12} />
          </span>{' '}
          {t.booked}
        </li>
        <li>
          <span className="slot-swatch closed" aria-hidden="true" /> {t.closed}
        </li>
        <li>
          <span className="slot-swatch selected" aria-hidden="true">
            <Icon name="check" size={12} />
          </span>{' '}
          {t.selected}
        </li>
      </ul>

      {loadError && <Banner kind="error" title={t.loadError} />}
      {!loadError && grid === null && <p role="status">{vi.loading}</p>}
      {!loadError && grid !== null && grid.courts.length === 0 && <p>{t.empty}</p>}
      {!loadError && grid !== null && grid.courts.length > 0 && (
        <>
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
          <div className="calendar">
            {grid.courts.map((c, row) => (
              <div
                key={c.id}
                className={`court-row${c.id === tabCourt ? ' active' : ''}`}
                role="group"
                aria-label={`${c.name} · ${c.openTime}–${c.closeTime}`}
              >
                <p className="court-label">
                  <strong>{c.name}</strong> · {c.openTime}–{c.closeTime}
                </p>
                <div className="slots">
                  {c.slots.map((s, col) => {
                    const isSelected =
                      selection?.courtId === c.id && col >= selection.from && col <= selection.to;
                    const canPick =
                      selectable(s.status, s.start) ||
                      (selection?.courtId === c.id &&
                        selection.from === selection.to &&
                        col > selection.from &&
                        s.status === 'AVAILABLE' &&
                        bookable);
                    const word = isSelected ? t.selected : STATUS_TEXT[s.status];
                    return (
                      <button
                        key={s.start}
                        type="button"
                        data-slot={`${String(row)}-${String(col)}`}
                        className={`slot ${s.status.toLowerCase()}${isSelected ? ' selected' : ''}`}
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
                        <span className="slot-word">{word}</span>
                        {isSelected && <Icon name="check" size={16} />}
                        {!isSelected && s.status === 'BOOKED' && <Icon name="x" size={16} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <aside className="selection-panel" aria-label={t.selection}>
        <h2>{t.selection}</h2>
        {hint !== null && <p className="field-error">{hint}</p>}
        {chosen === null ? (
          <p className="muted">{t.nothingSelected}</p>
        ) : (
          <dl className="details compact selection-facts">
            <dt>{t.court}</dt>
            <dd>{chosen.courtName}</dd>
            <dt>{t.date}</dt>
            <dd>{date === null ? '' : formatDate(date)}</dd>
            <dt>{t.time}</dt>
            <dd className="selection-time">
              {chosen.startTime}–{chosen.endTime}
            </dd>
            <dt>{t.duration}</dt>
            <dd>{formatDuration(chosen.slots * 30)}</dd>
          </dl>
        )}
        {chosen !== null && chosen.slots === 1 && <p className="field-hint">{t.oneSlotHint}</p>}
        {ready && user?.role !== 'PLAYER' && <p>{t.loginForPrice}</p>}
        {quote.kind === 'loading' && <p role="status">{vi.loading}</p>}
        {quote.kind === 'ok' && (
          <p className="estimate">
            {t.estimate}: <strong>{formatVnd(quote.quote.totalPriceVnd)}</strong>
          </p>
        )}
        {quote.kind === 'error' && <Banner kind="error" title={quote.message} />}
        <button
          type="button"
          className="button-primary"
          disabled={!ready || (user?.role === 'PLAYER' && quote.kind !== 'ok')}
          onClick={onContinue}
        >
          {t.continue}
          <Icon name="arrowRight" size={18} />
        </button>
      </aside>
    </section>
  );
}
