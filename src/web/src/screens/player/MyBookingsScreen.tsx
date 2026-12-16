import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import { playerApi, type MyBooking, type MyBookings } from '../../api/player';
import { Banner } from '../../components/Banner';
import { Icon } from '../../components/Icon';
import { Dialog } from '../../components/Dialog';
import { StatusBadge } from '../../components/StatusBadge';
import { usePageTitle } from '../../components/usePageTitle';
import { formatDuration, formatVnd } from '../../i18n/format';
import { longDate } from '../../i18n/longDate';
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
    <section className={`page my-bookings tab-${tab}`}>
      <h1>{t.title}</h1>
      {result !== null && <Banner kind={result.ok ? 'success' : 'error'} title={result.message} />}
      {loadError && <Banner kind="error" title={t.loadError} />}
      <div className="bookings-layout">
        <div className="bookings-main">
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
              <div className="bookings-empty">
                <div className="empty-ticket" aria-hidden="true">
                  <span className="empty-mark">--:--</span>
                </div>
                <p className="empty-title">{t.empty}</p>
                <Link className="button-primary" to="/availability">
                  {t.findCourt}
                  <Icon name="arrowRight" size={20} />
                </Link>
              </div>
            )}
            <ul className="card-list booking-list-cards">
              {list.map((b) => (
                <li key={b.id} className={`card booking-card status-${b.status.toLowerCase()}`}>
                  <div className="booking-top">
                    <span className="booking-date">{longDate(b.date)}</span>
                    <StatusBadge status={b.status} />
                  </div>
                  <h2 className="booking-time">
                    {b.startTime}–{b.endTime}
                  </h2>
                  <p className="booking-court">
                    {b.courtName} · {formatDuration(b.durationMinutes)}
                  </p>
                  <div className="booking-meta">
                    <p className="booking-price">
                      {t.lockedPrice}: {formatVnd(b.totalPriceVnd)}
                    </p>
                    <p className="booking-code">
                      {vi.confirm.code} {b.code}
                    </p>
                  </div>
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
        </div>
        {data !== null && (list.length > 0 || data.quota.usedMinutes > 0) && (
          <aside className="quota" aria-label={t.quota}>
            <p className="quota-label">{t.quota}</p>
            <p className="quota-used">
              {t.quotaUsed(hours(data.quota.usedMinutes), hours(data.quota.quotaMinutes))}
            </p>
            <progress
              max={data.quota.quotaMinutes}
              value={data.quota.usedMinutes}
              aria-label={t.quota}
            />
          </aside>
        )}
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
            <p className="dialog-text">{t.dialogText}</p>
            <div className="dialog-summary">
              <p className="booking-date">{longDate(target.date)}</p>
              <p className="booking-time">
                {target.startTime}–{target.endTime}
              </p>
              <p>
                {target.courtName} · {t.lockedPrice}: {formatVnd(target.totalPriceVnd)}
              </p>
            </div>
          </>
        )}
        <div className="dialog-actions stacked-mobile">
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
