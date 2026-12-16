import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../api/client';
import {
  playerApi,
  type BookingRequest,
  type CatalogCourt,
  type MyBooking,
  type PublicPolicy,
  type Quote,
} from '../../api/player';
import { Banner } from '../../components/Banner';
import { Icon } from '../../components/Icon';
import { StatusBadge } from '../../components/StatusBadge';
import { usePageTitle } from '../../components/usePageTitle';
import { formatDate, formatDuration, formatVnd, fromMinutes, toMinutes } from '../../i18n/format';
import { photoOf } from '../../app/courtPhotos';
import { longDate } from '../../i18n/longDate';
import { vi } from '../../i18n/vi';

type Problem =
  | { readonly kind: 'rule'; readonly message: string; readonly earliest?: string | undefined }
  | { readonly kind: 'failed' };

/** "2026-11-02T18:00" → "18:00 02/11/2026". */
const formatLocalDateTime = (value: string): string =>
  `${value.slice(11, 16)} ${formatDate(value.slice(0, 10))}`;

/** SCR-05 Booking Confirmation (UC-06 steps 7 – 12, A3, A5). */
export function ConfirmScreen() {
  const t = vi.confirm;
  usePageTitle(t.title);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const request = useMemo<BookingRequest>(
    () => ({
      courtId: params.get('court') ?? '',
      date: params.get('date') ?? '',
      startTime: params.get('start') ?? '',
      endTime: params.get('end') ?? '',
    }),
    [params],
  );
  const backTo = `/availability?date=${encodeURIComponent(request.date)}&court=${encodeURIComponent(request.courtId)}`;
  const [quote, setQuote] = useState<Quote | null>(null);
  const [policy, setPolicy] = useState<PublicPolicy | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [changed, setChanged] = useState<{ old: number; current: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [booking, setBooking] = useState<MyBooking | null>(null);
  // Surface, area and photograph of the court come from the catalog (Penpot SCR-05 ticket).
  const [facts, setFacts] = useState<{ court: CatalogCourt; index: number } | null>(null);

  const onError = (error: unknown) => {
    if (error instanceof ApiError && error.code === 'SLOT_TAKEN') {
      void navigate(backTo, { state: { message: error.message } });
    } else if (error instanceof ApiError && error.status === 400) {
      setProblem({ kind: 'rule', message: error.message, earliest: error.details.earliestStart });
    } else if (!(error instanceof ApiError && error.status === 401)) {
      setProblem({ kind: 'failed' });
    }
  };

  useEffect(() => {
    playerApi.quote(request).then(({ quote: q }) => {
      setQuote(q);
    }, onError);
    playerApi.policy().then(
      ({ policy: p }) => {
        setPolicy(p);
      },
      () => undefined,
    );
    playerApi.courts().then(
      ({ courts }) => {
        const index = courts.findIndex((c) => c.id === request.courtId);
        const court = courts[index];
        setFacts(court === undefined ? null : { court, index });
      },
      () => undefined,
    );
    // The quote is requested once per selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const confirm = async (expected: number) => {
    setBusy(true);
    setProblem(null);
    try {
      const { booking: created } = await playerApi.book(request, expected);
      setBooking(created);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PRICE_CHANGED' && quote !== null) {
        setChanged({
          old: changed?.current ?? quote.totalPriceVnd,
          current: error.currentPriceVnd ?? 0,
        });
      } else {
        onError(error);
      }
    } finally {
      setBusy(false);
    }
  };

  if (booking !== null) {
    const start = toMinutes(booking.startTime);
    const opens = fromMinutes(start - (policy?.checkInOpensBeforeMinutes ?? 15));
    const closes = fromMinutes(start + (policy?.checkInClosesAfterMinutes ?? 25));
    return (
      <section className="page narrow success-page">
        <div className="ticket success-ticket">
          <div className="success-head">
            <span className="success-disc" aria-hidden="true">
              <Icon name="check" size={24} />
            </span>
            <div>
              <p className="success-title" role="status">
                {t.successTitle}
              </p>
              <p>
                {t.code} {booking.code}
              </p>
            </div>
          </div>
          <p className="ticket-date">{longDate(booking.date)}</p>
          <p className="ticket-time">
            {booking.startTime}–{booking.endTime}
          </p>
          <p className="ticket-court">
            {booking.courtName} · {formatDuration(toMinutes(booking.endTime) - start)}
          </p>
          <StatusBadge status={booking.status} />
          <p className="ticket-total">
            <span>{t.total}</span>
            <strong>{formatVnd(booking.totalPriceVnd)}</strong>
          </p>
          <div className="ticket-note">
            <Icon name="clock" size={22} />
            <div>
              <p>
                <strong>{t.checkInReminder(opens, closes)}</strong>
              </p>
              <p>{t.payAtVenue}</p>
            </div>
          </div>
        </div>
        <div className="actions stacked">
          <Link className="button-primary" to="/my-bookings">
            {t.goMyBookings}
          </Link>
          <Link className="button-secondary" to={`/availability?date=${booking.date}`}>
            {t.bookMore}
          </Link>
        </div>
      </section>
    );
  }

  const deadlineHours =
    policy === null ? '6' : String(policy.cancellationDeadlineMinutes / 60).replace('.', ',');

  return (
    <section className="page confirm-page">
      <Link className="back-link" to={backTo}>
        <Icon name="chevronLeft" size={18} />
        {t.back}
      </Link>
      <h1>{t.title}</h1>
      {problem?.kind === 'rule' && (
        <Banner kind="error" title={problem.message}>
          {problem.earliest !== undefined && (
            <p>
              {t.earliest}: {formatLocalDateTime(problem.earliest)}
            </p>
          )}
          <Link className="button-secondary" to={backTo}>
            {t.pickOther}
          </Link>
        </Banner>
      )}
      {problem?.kind === 'failed' && <Banner kind="error" title={t.failed} />}
      {changed !== null && (
        <Banner kind="warning" title={t.priceChanged}>
          <p>
            {t.oldTotal}: {formatVnd(changed.old)} · {t.newTotal}:{' '}
            <strong>{formatVnd(changed.current)}</strong>
          </p>
        </Banner>
      )}
      {quote === null && problem === null && <p role="status">{vi.loading}</p>}
      {quote !== null && (
        <div className="confirm-layout">
          <div className="ticket">
            <h2 className="visually-hidden">{t.info}</h2>
            <p className="ticket-date">{longDate(quote.date)}</p>
            <p className="ticket-time">
              {quote.startTime}–{quote.endTime}
            </p>
            <div className="ticket-foot">
              <div>
                <p className="ticket-court">
                  <strong>{quote.courtName}</strong>
                  <span className="ticket-sep" aria-hidden="true">
                    {' · '}
                  </span>
                  <span className="visually-hidden">, </span>
                  <span>{formatDuration(quote.durationMinutes)}</span>
                </p>
                {facts !== null && (
                  <p className="ticket-meta">
                    {facts.court.surfaceType} · {facts.court.location}
                  </p>
                )}
              </div>
              {facts !== null && (
                <img
                  className="ticket-photo"
                  src={`/assets/img/${photoOf(facts.index)}-800.webp`}
                  alt=""
                  width={800}
                  height={530}
                  decoding="async"
                />
              )}
            </div>
          </div>
          <div className="panel price-panel">
            <h2>{t.price}</h2>
            <ul className="price-lines">
              {quote.breakdown.map((line) => (
                <li key={line.startTime}>
                  <span className={`band band-${line.band.toLowerCase()}`}>
                    {t.band[line.band]}
                  </span>
                  <span className="line-amount">{formatVnd(line.amountVnd)}</span>
                  <span className="line-desc">
                    <span className="line-time">
                      {line.startTime}–{line.endTime}
                    </span>
                    <span className="line-sep"> · </span>
                    <span className="line-blocks">
                      {t.perBlock(line.blocks, formatVnd(line.amountVnd / line.blocks))}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="price-total">
              <span>{t.total}</span>
              <strong>{formatVnd(changed?.current ?? quote.totalPriceVnd)}</strong>
            </p>
            <div className="policy-box">
              <h3>{t.policyTitle}</h3>
              <ul>
                <li>
                  <Icon name="shield" size={18} />
                  {t.priceFixed}
                </li>
                <li>
                  <Icon name="clock" size={18} />
                  {t.cancelRule(deadlineHours)}
                </li>
                <li>
                  <Icon name="receipt" size={18} />
                  {t.payAtVenue}
                </li>
              </ul>
            </div>
            <div className="confirm-actions">
              <button
                type="button"
                className="button-primary"
                disabled={busy}
                onClick={() => void confirm(changed?.current ?? quote.totalPriceVnd)}
              >
                {busy ? t.submitting : changed === null ? t.submit : t.confirmNew}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
