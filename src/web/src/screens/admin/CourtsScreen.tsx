import { useCallback, useEffect, useState } from 'react';
import { adminApi, type AdminCourt, type CourtBooking, type CourtInput } from '../../api/admin';
import { ApiError } from '../../api/client';
import { Banner } from '../../components/Banner';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { TextField } from '../../components/fields';
import { StatusBadge } from '../../components/StatusBadge';
import { usePageTitle } from '../../components/usePageTitle';
import { formatDate } from '../../i18n/format';
import { vi } from '../../i18n/vi';

const t = vi.admin.courts;
type Result = {
  readonly ok: boolean;
  readonly message: string;
  readonly bookings?: readonly CourtBooking[];
};
type Form = { readonly id: string | null; readonly values: Record<keyof CourtInput, string> };

const empty: Form = { id: null, values: { name: '', location: '', capacity: '', surfaceType: '' } };

function BookingList({ bookings }: { readonly bookings: readonly CourtBooking[] }) {
  return (
    <ul className="booking-list">
      {bookings.map((b) => (
        <li key={b.bookingId}>
          {formatDate(b.date)} · {b.startTime}–{b.endTime} · {b.customerName ?? '—'} ·{' '}
          <StatusBadge status={b.status} />
        </li>
      ))}
    </ul>
  );
}

/** SCR-10 Court Management (UC-17 – UC-19). */
export function CourtsScreen() {
  usePageTitle(t.title);
  const [courts, setCourts] = useState<readonly AdminCourt[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [hours, setHours] = useState<{ court: AdminCourt; open: string; close: string } | null>(
    null,
  );
  const [impact, setImpact] = useState<readonly CourtBooking[] | null>(null);
  const [hoursError, setHoursError] = useState<string | null>(null);
  const [status, setStatus] = useState<AdminCourt | null>(null);

  const fetchCourts = useCallback(() => {
    adminApi.courts().then(
      ({ courts: list }) => {
        setCourts(list);
        setLoadError(false);
      },
      () => {
        setLoadError(true);
      },
    );
  }, []);

  useEffect(fetchCourts, [fetchCourts]);

  const failure = (error: unknown): Result => ({
    ok: false,
    message: error instanceof ApiError ? error.message : vi.network,
    ...(error instanceof ApiError && error.bookings.length > 0
      ? { bookings: error.bookings as CourtBooking[] }
      : {}),
  });

  const saveCourt = async () => {
    if (form === null) return;
    setBusy(true);
    try {
      const input = {
        ...form.values,
        capacity: Number(form.values.capacity) || form.values.capacity,
      };
      if (form.id === null) await adminApi.createCourt(input);
      else await adminApi.updateCourt(form.id, input);
      setForm(null);
      setResult({ ok: true, message: t.saved });
      fetchCourts();
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) setFormErrors(error.fields);
      else {
        setForm(null);
        setResult(failure(error));
      }
    } finally {
      setBusy(false);
    }
  };

  const previewHours = async () => {
    if (hours === null) return;
    setHoursError(null);
    try {
      setImpact((await adminApi.hoursImpact(hours.court.id, hours.open, hours.close)).bookings);
    } catch (error) {
      setImpact(null);
      setHoursError(error instanceof ApiError ? error.message : vi.network);
    }
  };

  const saveHours = async () => {
    if (hours === null) return;
    setBusy(true);
    try {
      await adminApi.changeHours(hours.court.id, hours.open, hours.close);
      setHours(null);
      setResult({ ok: true, message: t.hoursSaved });
      fetchCourts();
    } catch (error) {
      setHoursError(error instanceof ApiError ? error.message : vi.network);
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async () => {
    if (status === null) return;
    const court = status;
    setBusy(true);
    setStatus(null);
    try {
      if (court.status === 'ACTIVE') {
        await adminApi.deactivate(court.id);
        setResult({ ok: true, message: t.deactivated });
      } else {
        await adminApi.activate(court.id);
        setResult({ ok: true, message: t.activated });
      }
    } catch (error) {
      setResult(failure(error));
    } finally {
      setBusy(false);
      fetchCourts();
    }
  };

  const field = (key: keyof CourtInput, label: string, type = 'text') =>
    form === null ? null : (
      <TextField
        label={label}
        type={type}
        value={form.values[key]}
        error={formErrors[key]}
        onChange={(e) => {
          setForm({ ...form, values: { ...form.values, [key]: e.target.value } });
        }}
      />
    );

  return (
    <section className="page wide">
      <div className="page-head">
        <h1>{t.title}</h1>
        <button
          type="button"
          className="button-primary"
          onClick={() => {
            setFormErrors({});
            setForm(empty);
          }}
        >
          {t.add}
        </button>
      </div>
      <p className="muted">{t.note}</p>
      {result !== null && (
        <Banner kind={result.ok ? 'success' : 'error'} title={result.message}>
          {result.bookings !== undefined && <BookingList bookings={result.bookings} />}
        </Banner>
      )}
      {loadError && <Banner kind="error" title={vi.catalog.loadError} />}
      {courts === null && !loadError && <p role="status">{vi.loading}</p>}
      {courts !== null && (
        <table className="schedule">
          <thead>
            <tr>
              <th scope="col">{t.name}</th>
              <th scope="col">{t.location}</th>
              <th scope="col">{t.capacity}</th>
              <th scope="col">{t.surface}</th>
              <th scope="col">{t.hours}</th>
              <th scope="col">{t.status}</th>
              <th scope="col">{vi.admin.actions}</th>
            </tr>
          </thead>
          <tbody>
            {courts.map((c) => (
              <tr key={c.id}>
                <td data-label={t.name}>
                  <strong>{c.name}</strong>
                </td>
                <td data-label={t.location}>{c.location}</td>
                <td data-label={t.capacity}>{c.capacity}</td>
                <td data-label={t.surface}>{c.surfaceType}</td>
                <td data-label={t.hours}>
                  {c.openTime}–{c.closeTime}
                </td>
                <td data-label={t.status}>
                  <span>
                    <span
                      className={`badge ${c.status === 'ACTIVE' ? 'badge-completed' : 'badge-cancelled'}`}
                    >
                      {c.status === 'ACTIVE' ? t.active : t.inactive}
                    </span>
                  </span>
                </td>
                <td data-label={vi.admin.actions}>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="button-secondary"
                      aria-label={`${t.edit} ${c.name}`}
                      onClick={() => {
                        setFormErrors({});
                        setForm({
                          id: c.id,
                          values: {
                            name: c.name,
                            location: c.location,
                            capacity: String(c.capacity),
                            surfaceType: c.surfaceType,
                          },
                        });
                      }}
                    >
                      {t.edit}
                    </button>
                    <button
                      type="button"
                      className="button-secondary"
                      aria-label={`${t.changeHours} ${c.name}`}
                      onClick={() => {
                        setImpact(null);
                        setHoursError(null);
                        setHours({ court: c, open: c.openTime, close: c.closeTime });
                      }}
                    >
                      {t.changeHours}
                    </button>
                    <button
                      type="button"
                      className={c.status === 'ACTIVE' ? 'button-danger' : 'button-primary'}
                      disabled={busy}
                      aria-label={`${c.status === 'ACTIVE' ? t.deactivate : t.activate} ${c.name}`}
                      onClick={() => {
                        setResult(null);
                        setStatus(c);
                      }}
                    >
                      {c.status === 'ACTIVE' ? t.deactivate : t.activate}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Dialog
        title={form?.id === null ? t.addTitle : t.editTitle}
        open={form !== null}
        onClose={() => {
          setForm(null);
        }}
      >
        <div className="stack">
          {field('name', t.name)}
          {field('location', t.location)}
          {field('capacity', t.capacity, 'number')}
          {field('surfaceType', t.surface)}
        </div>
        <div className="dialog-actions">
          <button
            type="button"
            className="button-secondary"
            data-autofocus
            onClick={() => {
              setForm(null);
            }}
          >
            {vi.admin.back}
          </button>
          <button
            type="button"
            className="button-primary"
            disabled={busy}
            onClick={() => void saveCourt()}
          >
            {vi.admin.save}
          </button>
        </div>
      </Dialog>

      <Dialog
        title={`${t.hoursTitle}${hours === null ? '' : ` – ${hours.court.name}`}`}
        open={hours !== null}
        onClose={() => {
          setHours(null);
        }}
      >
        {hours !== null && (
          <div className="stack">
            <div className="two-columns">
              <TextField
                label={t.open}
                inputMode="numeric"
                placeholder="HH:MM"
                value={hours.open}
                onChange={(e) => {
                  setImpact(null);
                  setHours({ ...hours, open: e.target.value });
                }}
              />
              <TextField
                label={t.close}
                inputMode="numeric"
                placeholder="HH:MM"
                value={hours.close}
                onChange={(e) => {
                  setImpact(null);
                  setHours({ ...hours, close: e.target.value });
                }}
              />
            </div>
            {hoursError !== null && <Banner kind="error" title={hoursError} />}
            {impact !== null && (
              <div>
                {impact.length === 0 ? <p>{t.noneAffected}</p> : <p>{t.kept}</p>}
                {impact.length > 0 && <BookingList bookings={impact} />}
                <p className="muted">{t.hoursEffect}</p>
              </div>
            )}
          </div>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="button-secondary"
            data-autofocus
            onClick={() => {
              setHours(null);
            }}
          >
            {vi.admin.back}
          </button>
          {impact === null ? (
            <button type="button" className="button-primary" onClick={() => void previewHours()}>
              {t.preview}
            </button>
          ) : (
            <button
              type="button"
              className="button-primary"
              disabled={busy}
              onClick={() => void saveHours()}
            >
              {vi.admin.confirm}
            </button>
          )}
        </div>
      </Dialog>

      <ConfirmDialog
        title={status?.status === 'ACTIVE' ? t.deactivateTitle : t.activateTitle}
        open={status !== null}
        danger={status?.status === 'ACTIVE'}
        busy={busy}
        onClose={() => {
          setStatus(null);
        }}
        onConfirm={() => void toggleStatus()}
      >
        <p>
          <strong>{status?.name}</strong>
        </p>
        <p>{status?.status === 'ACTIVE' ? t.deactivateText : t.activateText}</p>
      </ConfirmDialog>
    </section>
  );
}
