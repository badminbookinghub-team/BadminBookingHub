import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { ApiError } from '../../api/client';
import { playerApi } from '../../api/player';
import {
  staffApi,
  type ScheduleRow,
  type ScheduleView,
  type StaffCancelReason,
} from '../../api/staff';
import { Banner } from '../../components/Banner';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { DateField } from '../../components/DateField';
import { RadioGroup } from '../../components/fields';
import { StatusBadge } from '../../components/StatusBadge';
import { usePageTitle } from '../../components/usePageTitle';
import { usePolling } from '../../components/usePolling';
import { formatVnd } from '../../i18n/format';
import { longDate } from '../../i18n/longDate';
import { vi } from '../../i18n/vi';

type Target = { readonly row: ScheduleRow; readonly courtName: string };

/** SCR-08 Daily Schedule (UC-12 – UC-14, UC-16), polled every 2 s (ADR-005). */
export function ScheduleScreen() {
  const t = vi.schedule;
  usePageTitle(t.title);
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [today, setToday] = useState<string | null>(null);
  const [view, setView] = useState<ScheduleView | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(() => {
    const message = (location.state as { message?: string } | null)?.message;
    return message === undefined ? null : { ok: true, message };
  });
  const [busy, setBusy] = useState(false);
  /** The row the last action changed, tinted lime as on Penpot "Check-in thành công". */
  const [changed, setChanged] = useState<string | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [reason, setReason] = useState<StaffCancelReason | null>(null);
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);
  const dialogForm = useRef<HTMLDivElement>(null);

  useEffect(() => {
    playerApi.policy().then(
      ({ policy }) => {
        setToday(policy.today);
      },
      () => {
        setLoadError(true);
      },
    );
  }, []);

  const date = params.get('date') ?? today;

  const load = useCallback(async () => {
    if (date === null) return;
    try {
      setView(await staffApi.schedule(date));
      setLoadError(false);
    } catch {
      setView(null);
      setLoadError(true);
    }
  }, [date]);

  usePolling(load, 2000);

  const run = async (id: string, action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setResult(null);
    setChanged(null);
    try {
      await action();
      setResult({ ok: true, message: success });
      setChanged(id);
    } catch (error) {
      setResult({ ok: false, message: error instanceof ApiError ? error.message : vi.network });
    } finally {
      setBusy(false);
      await load();
    }
  };

  const confirmCancel = async () => {
    if (target === null) return;
    if (reason === null) {
      setReasonError(t.reasonRequired);
      dialogForm.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    const id = target.row.id;
    setTarget(null);
    await run(id, () => staffApi.cancel(id, reason), t.cancelled);
  };

  const openCancel = (row: ScheduleRow, courtName: string) => {
    setReason(null);
    setReasonError(undefined);
    setTarget({ row, courtName });
  };

  return (
    <section className="page wide schedule-page">
      <div className="schedule-head">
        <div>
          <h1>{t.title}</h1>
          {date !== null && <p className="schedule-date">{longDate(date)}</p>}
        </div>
        <div className="schedule-tools">
          {date !== null && today !== null && (
            <DateField
              toolbar
              label={t.date}
              value={date}
              today={today}
              onChange={(next) => {
                setResult(null);
                setChanged(null);
                setParams({ date: next }, { replace: true });
              }}
            />
          )}
          <Link className="button-primary" to="/front-desk/walk-in">
            <Icon name="walk" size={20} />
            {t.newWalkIn}
          </Link>
        </div>
      </div>
      {result !== null && <Banner kind={result.ok ? 'success' : 'error'} title={result.message} />}
      {loadError && (
        <>
          <Banner kind="error" title={t.loadError} />
          <button
            type="button"
            className="button-secondary retry-button"
            onClick={() => void load()}
          >
            {t.retry}
          </button>
        </>
      )}
      {!loadError && view === null && <p role="status">{vi.loading}</p>}
      {!loadError && view !== null && (
        <>
          {view.isToday && (
            <ul className="court-status" aria-label={t.courtStatus}>
              {view.courts.map((c) => (
                <li key={c.id} className={c.currentStatus === 'IN_USE' ? 'in-use' : 'free'}>
                  <strong>
                    {c.name}
                    <span className="visually-hidden">{': '}</span>
                  </strong>
                  <span className="court-state">
                    <Icon name={c.currentStatus === 'IN_USE' ? 'users' : 'checkCircle'} size={18} />
                    {c.currentStatus === 'IN_USE' ? t.inUse : t.free}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {view.courts.every((c) => c.bookings.length === 0) ? (
            <div className="empty-ticket schedule-empty">
              <span className="empty-mark" aria-hidden="true">
                --:--
              </span>
              <p>{t.empty}</p>
            </div>
          ) : (
            <table className="schedule schedule-day">
              <thead>
                <tr>
                  <th scope="col">{t.court}</th>
                  <th scope="col">{t.time}</th>
                  <th scope="col">{t.customer}</th>
                  <th scope="col">{t.phone}</th>
                  <th scope="col">{t.status}</th>
                  <th scope="col">{t.actions}</th>
                </tr>
              </thead>
              <tbody>
                {view.courts.flatMap((c) =>
                  c.bookings.map((row) => {
                    const slot = `${c.name} ${row.startTime}–${row.endTime}`;
                    return (
                      <tr key={row.id} className={row.id === changed ? 'just-changed' : undefined}>
                        <td data-label={t.court}>{c.name}</td>
                        <td data-label={t.time}>
                          {row.startTime}–{row.endTime}
                        </td>
                        <td data-label={t.customer}>{row.customerName}</td>
                        <td data-label={t.phone}>{row.customerPhone}</td>
                        <td data-label={t.status}>
                          <span className="status-cell">
                            <StatusBadge status={row.status} />
                            {row.channel === 'WALK_IN' && (
                              <span className="badge badge-walk-in">
                                <Icon name="walk" size={16} />
                                {t.walkInTag}
                              </span>
                            )}
                          </span>
                        </td>
                        <td data-label={t.actions}>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="button-primary"
                              disabled={busy || !row.actions.checkIn}
                              aria-label={`${t.checkIn} ${slot}`}
                              onClick={() =>
                                void run(row.id, () => staffApi.checkIn(row.id), t.checkedIn)
                              }
                            >
                              {t.checkIn}
                            </button>
                            <button
                              type="button"
                              className="button-secondary"
                              disabled={busy || !row.actions.noShow}
                              aria-label={`${t.noShow} ${slot}`}
                              onClick={() =>
                                void run(row.id, () => staffApi.noShow(row.id), t.markedNoShow)
                              }
                            >
                              {t.noShow}
                            </button>
                            <button
                              type="button"
                              className="button-danger"
                              disabled={busy || !row.actions.cancel}
                              aria-label={`${t.cancel} ${slot}`}
                              onClick={() => {
                                openCancel(row, c.name);
                              }}
                            >
                              {t.cancel}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }),
                )}
              </tbody>
            </table>
          )}
        </>
      )}
      <Dialog
        title={t.cancelTitle}
        open={target !== null}
        onClose={() => {
          setTarget(null);
        }}
      >
        {target !== null && (
          <div ref={dialogForm}>
            <div className="dialog-summary">
              <p className="booking-date">
                {target.courtName}
                {date !== null && ` · ${longDate(date)}`}
              </p>
              <p className="booking-time">
                {target.row.startTime}–{target.row.endTime}
              </p>
              <p>
                {target.row.customerName} · {target.row.customerPhone}
              </p>
              <p className="dialog-summary-price">
                {t.price}: {formatVnd(target.row.totalPriceVnd)}
              </p>
            </div>
            <RadioGroup<StaffCancelReason>
              legend={t.reason}
              name="reason"
              value={reason}
              error={reasonError}
              options={[
                { value: 'CUSTOMER_REQUEST', label: t.reasonCustomer },
                { value: 'VENUE_PROBLEM', label: t.reasonVenue },
              ]}
              onChange={(value) => {
                setReason(value);
                setReasonError(undefined);
              }}
            />
          </div>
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
          <button type="button" className="button-danger" onClick={() => void confirmCancel()}>
            {t.confirmCancel}
          </button>
        </div>
      </Dialog>
    </section>
  );
}
