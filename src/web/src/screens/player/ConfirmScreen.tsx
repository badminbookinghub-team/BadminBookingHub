import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../api/client';
import {
  playerApi,
  type BookingRequest,
  type MyBooking,
  type PublicPolicy,
  type Quote,
} from '../../api/player';
import { Banner } from '../../components/Banner';
import { Icon } from '../../components/Icon';
import { StatusBadge } from '../../components/StatusBadge';
import { usePageTitle } from '../../components/usePageTitle';
import { formatDate, formatDuration, formatVnd, fromMinutes, toMinutes } from '../../i18n/format';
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
        <div className="ticket">
          <Banner kind="success" title={t.successTitle} />
          <dl className="ticket-facts">
            <dt>{t.code}</dt>
            <dd>
              {booking.code} <StatusBadge status={booking.status} />
            </dd>
            <dt>{vi.calendar.court}</dt>
            <dd>{booking.courtName}</dd>
            <dt>{vi.calendar.date}</dt>
            <dd>{formatDate(booking.date)}</dd>
            <dt>{vi.calendar.time}</dt>
            <dd className="ticket-time">
              {booking.startTime}–{booking.endTime}
            </dd>
            <dt>{t.total}</dt>
            <dd className="ticket-total">{formatVnd(booking.totalPriceVnd)}</dd>
          </dl>
          <p className="ticket-note">
            <Icon name="clock" />
            {t.checkInReminder(opens, closes)}
          </p>
        </div>
        <div className="actions">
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
            <dl className="ticket-facts">
              <dt>{vi.calendar.date}</dt>
              <dd className="ticket-date">{formatDate(quote.date)}</dd>
              <dt>{vi.calendar.time}</dt>
              <dd className="ticket-time">
                {quote.startTime}–{quote.endTime}
              </dd>
              <dt>{vi.calendar.court}</dt>
              <dd className="ticket-court">{quote.courtName}</dd>
              <dt>{vi.calendar.duration}</dt>
              <dd>{formatDuration(quote.durationMinutes)}</dd>
            </dl>
          </div>
          <div className="panel price-panel">
            <h2>{t.price}</h2>
            <table className="breakdown">
              <tbody>
                {quote.breakdown.map((line) => (
                  <tr key={line.startTime}>
                    <th scope="row" className={`band-line band-line-${line.band.toLowerCase()}`}>
                      {line.startTime}–{line.endTime} · {t.band[line.band]}
                    </th>
                    <td>
                      {line.blocks} × {formatVnd(line.hourlyRateVnd / 2)}
                    </td>
                    <td>{formatVnd(line.amountVnd)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>
                    {t.total}
                  </th>
                  <td>
                    <strong>{formatVnd(changed?.current ?? quote.totalPriceVnd)}</strong>
                  </td>
                </tr>
              </tfoot>
            </table>
            <Banner kind="info" title={t.policyTitle}>
              <ul>
                <li>{t.priceFixed}</li>
                <li>{t.cancelRule(deadlineHours)}</li>
                <li>{t.payAtVenue}</li>
              </ul>
            </Banner>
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
      )}
    </section>
  );
}
