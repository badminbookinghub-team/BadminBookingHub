import { useCallback, useEffect, useState } from 'react';
import { adminApi, type AdminCourt, type Holiday, type PriceList } from '../../api/admin';
import { ApiError } from '../../api/client';
import { Banner } from '../../components/Banner';
import { Icon } from '../../components/Icon';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { parseDate } from '../../components/DateField';
import { SelectField, TextField } from '../../components/fields';
import { usePageTitle } from '../../components/usePageTitle';
import { formatDate, formatVnd } from '../../i18n/format';
import { vi } from '../../i18n/vi';

const t = vi.admin.prices;
type Band = 'normal' | 'peak' | 'weekend';
const BANDS: readonly { key: Band; label: string; short: string }[] = [
  { key: 'normal', label: t.normal, short: vi.confirm.band.NORMAL },
  { key: 'peak', label: t.peak, short: vi.confirm.band.PEAK },
  { key: 'weekend', label: t.weekend, short: vi.confirm.band.WEEKEND },
];

/** 80000 → "80.000": rates read with the thousands dot, as on Penpot SCR-11. */
const grouped = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** "90000" or "90.000" → 90000; anything else is sent as typed so the API reports it (UC-20 A1). */
const asNumber = (text: string): number | string =>
  /^\d+$/.test(text) || /^\d{1,3}(\.\d{3})+$/.test(text) ? Number(text.replace(/\./g, '')) : text;

/** SCR-11 Price List & Public Holidays (UC-20, UC-21). */
export function PricesScreen() {
  usePageTitle(t.title);
  const [courts, setCourts] = useState<readonly AdminCourt[]>([]);
  const [courtId, setCourtId] = useState('');
  const [saved, setSaved] = useState<PriceList | null>(null);
  const [rates, setRates] = useState<Record<Band, string>>({ normal: '', peak: '', weekend: '' });
  const [rateErrors, setRateErrors] = useState<Record<string, string>>({});
  const [confirmRates, setConfirmRates] = useState(false);
  const [holidays, setHolidays] = useState<readonly Holiday[]>([]);
  const [newDate, setNewDate] = useState('');
  const [newName, setNewName] = useState('');
  const [dateError, setDateError] = useState<string | undefined>(undefined);
  const [confirmAdd, setConfirmAdd] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<Holiday | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchHolidays = useCallback(() => {
    adminApi.holidays().then(
      ({ holidays: list }) => {
        setHolidays(list);
      },
      () => undefined,
    );
  }, []);

  useEffect(() => {
    adminApi.courts().then(
      ({ courts: list }) => {
        setCourts(list);
        setCourtId((current) => (current === '' ? (list[0]?.id ?? '') : current));
      },
      () => undefined,
    );
    fetchHolidays();
  }, [fetchHolidays]);

  useEffect(() => {
    if (courtId === '') return;
    let active = true;
    adminApi.priceList(courtId).then(
      ({ priceList }) => {
        if (!active) return;
        setSaved(priceList);
        setRates({
          normal: grouped(priceList.normal),
          peak: grouped(priceList.peak),
          weekend: grouped(priceList.weekend),
        });
        setRateErrors({});
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [courtId]);

  const fail = (error: unknown) => {
    setResult({ ok: false, message: error instanceof ApiError ? error.message : vi.network });
  };

  const saveRates = async () => {
    setBusy(true);
    setConfirmRates(false);
    try {
      const { priceList } = await adminApi.savePriceList(courtId, {
        normal: asNumber(rates.normal),
        peak: asNumber(rates.peak),
        weekend: asNumber(rates.weekend),
      });
      setSaved(priceList);
      setRateErrors({});
      setResult({ ok: true, message: t.pricesSaved });
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) setRateErrors(error.fields);
      else fail(error);
    } finally {
      setBusy(false);
    }
  };

  const askAdd = () => {
    const iso = parseDate(newDate);
    if (iso === null) {
      setDateError(vi.date.invalid);
      return;
    }
    setDateError(undefined);
    setConfirmAdd(iso);
  };

  const addHoliday = async () => {
    if (confirmAdd === null) return;
    const iso = confirmAdd;
    setConfirmAdd(null);
    setBusy(true);
    try {
      await adminApi.addHoliday(iso, newName);
      setNewDate('');
      setNewName('');
      setResult({ ok: true, message: t.added });
      fetchHolidays();
    } catch (error) {
      if (error instanceof ApiError && error.status === 400)
        setDateError(error.fields.date ?? error.message);
      else fail(error);
    } finally {
      setBusy(false);
    }
  };

  const removeHoliday = async () => {
    if (confirmRemove === null) return;
    const date = confirmRemove.date;
    setConfirmRemove(null);
    setBusy(true);
    try {
      await adminApi.removeHoliday(date);
      setResult({ ok: true, message: t.removed });
      fetchHolidays();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const changes =
    saved === null
      ? []
      : BANDS.filter((b) => asNumber(rates[b.key]) !== saved[b.key]).map((b) => {
          const to = asNumber(rates[b.key]);
          return {
            ...b,
            from: formatVnd(saved[b.key]),
            to: typeof to === 'number' ? formatVnd(to) : to,
          };
        });

  return (
    <section className="page wide prices-page">
      <h1>{t.title}</h1>
      {result !== null && <Banner kind={result.ok ? 'success' : 'error'} title={result.message} />}
      <div className="admin-columns">
        <section className="panel" aria-labelledby="price-title">
          <h2 id="price-title">{t.priceList}</h2>
          <form
            className="stack"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setResult(null);
              setConfirmRates(true);
            }}
          >
            <SelectField
              label={t.court}
              value={courtId}
              onChange={(e) => {
                setCourtId(e.target.value);
              }}
            >
              {courts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
            {BANDS.map((b) => (
              <TextField
                key={b.key}
                label={b.label}
                inputMode="numeric"
                value={rates[b.key]}
                error={rateErrors[b.key]}
                onChange={(e) => {
                  setRates({ ...rates, [b.key]: e.target.value });
                }}
              />
            ))}
            {saved !== null && (
              <p className="peak-period">
                <Icon name="clock" size={18} />
                {t.peakPeriod(saved.peakStart, saved.peakEnd)}
              </p>
            )}
            <button type="submit" className="button-primary" disabled={busy || saved === null}>
              {t.savePrices}
            </button>
          </form>
        </section>

        <section className="panel" aria-labelledby="holiday-title">
          <h2 id="holiday-title">{t.holidays}</h2>
          {holidays.length === 0 ? (
            <p className="muted">{t.noHolidays}</p>
          ) : (
            <ul className="holiday-list">
              {holidays.map((h) => (
                <li key={h.date}>
                  <strong className="holiday-date">{formatDate(h.date)}</strong>
                  {h.name !== null && <span className="holiday-name">{h.name}</span>}
                  <button
                    type="button"
                    className="holiday-remove"
                    aria-label={t.remove(formatDate(h.date))}
                    onClick={() => {
                      setResult(null);
                      setConfirmRemove(h);
                    }}
                  >
                    <Icon name="trash" size={16} />
                    {t.removeShort}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="stack holiday-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setResult(null);
              askAdd();
            }}
          >
            <h3>{t.addHoliday}</h3>
            <div className="holiday-fields">
              <TextField
                label={t.holidayDate}
                inputMode="numeric"
                placeholder="DD/MM/YYYY"
                value={newDate}
                error={dateError}
                onChange={(e) => {
                  setNewDate(e.target.value);
                }}
              />
              <TextField
                label={t.holidayName}
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                }}
              />
            </div>
            <button type="submit" className="button-secondary" disabled={busy}>
              <Icon name="plus" size={20} />
              {t.addHoliday}
            </button>
          </form>
        </section>
      </div>

      <ConfirmDialog
        title={t.confirmTitle}
        subtitle={courts.find((c) => c.id === courtId)?.name}
        className="rates-dialog"
        open={confirmRates}
        busy={busy}
        onClose={() => {
          setConfirmRates(false);
        }}
        onConfirm={() => void saveRates()}
      >
        {changes.length === 0 ? (
          <p className="dialog-text">{t.noChange}</p>
        ) : (
          <ul className="rate-changes">
            {changes.map((c) => (
              <li key={c.key}>
                <span className="visually-hidden">{t.rateChange(c.label, c.from, c.to)}</span>
                <span className={`band band-${c.key}`} aria-hidden="true">
                  {c.short}
                </span>
                <span className="rate-from" aria-hidden="true">
                  {c.from}
                </span>
                <Icon name="arrowRight" size={24} />
                <span className="rate-to" aria-hidden="true">
                  {c.to}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="rates-effect">{t.pricesEffect}</p>
      </ConfirmDialog>

      <ConfirmDialog
        title={t.addHoliday}
        open={confirmAdd !== null}
        busy={busy}
        onClose={() => {
          setConfirmAdd(null);
        }}
        onConfirm={() => void addHoliday()}
      >
        <p>
          <strong>{confirmAdd === null ? '' : formatDate(confirmAdd)}</strong>
        </p>
        <p>{t.addEffect}</p>
      </ConfirmDialog>

      <ConfirmDialog
        title={t.removeTitle}
        open={confirmRemove !== null}
        danger
        busy={busy}
        onClose={() => {
          setConfirmRemove(null);
        }}
        onConfirm={() => void removeHoliday()}
      >
        <p>
          <strong>{confirmRemove === null ? '' : formatDate(confirmRemove.date)}</strong>
        </p>
        <p>{t.removeEffect}</p>
      </ConfirmDialog>
    </section>
  );
}
