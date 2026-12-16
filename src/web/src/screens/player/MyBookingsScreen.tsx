import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import { playerApi, type MyBooking, type MyBookings } from '../../api/player';
import { Banner } from '../../components/Banner';
import { Icon } from '../../components/Icon';
import { Dialog } from '../../components/Dialog';
import { StatusBadge } from '../../components/StatusBadge';
import { usePageTitle } from '../../components/usePageTitle';
import { formatDate, formatDuration, formatVnd } from '../../i18n/format';
import { vi } from '../../i18n/vi';

const hours = (minutes: number): string => String(minutes / 60).replace('.', ',');

/** SCR-06 My Bookings (UC-10) with online cancellation (UC-11). */
export function MyBookingsScreen() {
  const t = vi.myBookings;
  usePageTitle(t.title);
  const [data, setData] = useState<MyBookings | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [target, setTarget] = useState<MyBooking | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const load = useCallback(() => {
    playerApi.myBookings().then(
      (d) => {
        setData(d);
        setLoadError(false);
      },
      () => {
        setLoadError(true);
      },
    );
  }, []);

  useEffect(load, [load]);

  const cancel = async () => {
    if (target === null) return;
    setBusy(true);
    try {
      await playerApi.cancel(target.id);
      setResult({ ok: true, message: t.cancelled });
    } catch (error) {
      setResult({ ok: false, message: error instanceof ApiError ? error.message : vi.network });
    } finally {
      setBusy(false);
      setTarget(null);
      load();
    }
  };

  const list = data === null ? [] : data[tab];

  return (
    <section className="page">
      <h1>{t.title}</h1>
      {result !== null && <Banner kind={result.ok ? 'success' : 'error'} title={result.message} />}
      {loadError && <Banner kind="error" title={t.loadError} />}
      {data !== null && (
        <div className="quota">
          <p>
            <strong>{t.quota}:</strong>{' '}
            {t.quotaUsed(hours(data.quota.usedMinutes), hours(data.quota.quotaMinutes))}
          </p>
          <progress
            max={data.quota.quotaMinutes}
            value={data.quota.usedMinutes}
            aria-label={t.quota}
          />
        </div>
      )}
      <div className="tabs" role="tablist" aria-label={t.title}>
        {(['upcoming', 'past'] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`tab-${key}`}
            aria-selected={tab === key}
            aria-controls="bookings-panel"
            onClick={() => {
              setTab(key);
            }}
          >
            {t[key]}
          </button>
        ))}
      </div>
      <div id="bookings-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {data === null && !loadError && <p role="status">{vi.loading}</p>}
        {data !== null && list.length === 0 && (
          <div className="empty">
            <p>{t.empty}</p>
            <Link className="button-primary" to="/availability">
              {t.findCourt}
            </Link>
          </div>
        )}
        <ul className="card-list">
          {list.map((b) => (
            <li key={b.id} className="card booking-card">
              <div className="card-head">
                <h2>
                  <span className="booking-date">{formatDate(b.date)}</span>
                  <span className="booking-time">
                    {b.startTime}–{b.endTime}
                  </span>
                  <span className="booking-court">
                    {b.courtName} · {formatDuration(b.durationMinutes)}
                  </span>
                </h2>
                <StatusBadge status={b.status} />
              </div>
              <p className="booking-price">
                {t.lockedPrice}: <strong>{formatVnd(b.totalPriceVnd)}</strong>
              </p>
              <p className="booking-code">{b.code}</p>
              {b.onlineCancel === 'ALLOWED' && (
                <button
                  type="button"
                  className="button-danger"
                  onClick={() => {
                    setResult(null);
                    setTarget(b);
                  }}
                >
                  {t.cancel}
                </button>
              )}
              {b.onlineCancel === 'CONTACT_VENUE' && (
                <p className="note-warning">
                  <Icon name="info" size={18} />
                  {t.contactVenue}
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>
      <Dialog
        title={t.dialogTitle}
        open={target !== null}
        onClose={() => {
          setTarget(null);
        }}
      >
        {target !== null && (
          <>
            <p>{t.dialogText}</p>
            <dl className="details compact">
              <dt>{vi.calendar.court}</dt>
              <dd>{target.courtName}</dd>
              <dt>{vi.calendar.date}</dt>
              <dd>{formatDate(target.date)}</dd>
              <dt>{vi.calendar.time}</dt>
              <dd>
                {target.startTime}–{target.endTime}
              </dd>
              <dt>{t.lockedPrice}</dt>
              <dd>{formatVnd(target.totalPriceVnd)}</dd>
            </dl>
          </>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="button-secondary"
            data-autofocus
            onClick={() => {
              setTarget(null);
            }}
          >
            {vi.dialog.back}
          </button>
          <button
            type="button"
            className="button-danger"
            disabled={busy}
            onClick={() => void cancel()}
          >
            {t.confirmCancel}
          </button>
        </div>
      </Dialog>
    </section>
  );
}
