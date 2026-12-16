import { useCallback, useEffect, useState } from 'react';
import { adminApi, type AdminCourt, type Holiday, type PriceList } from '../../api/admin';
import { ApiError } from '../../api/client';
import { Banner } from '../../components/Banner';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { parseDate } from '../../components/DateField';
import { SelectField, TextField } from '../../components/fields';
import { usePageTitle } from '../../components/usePageTitle';
import { formatDate, formatVnd } from '../../i18n/format';
import { vi } from '../../i18n/vi';

const t = vi.admin.prices;
type Band = 'normal' | 'peak' | 'weekend';
const BANDS: readonly { key: Band; label: string }[] = [
  { key: 'normal', label: t.normal },
  { key: 'peak', label: t.peak },
  { key: 'weekend', label: t.weekend },
];

/** "90000" → 90000; anything else is sent as typed so the API reports it (UC-20 A1). */
const asNumber = (text: string): number | string => (/^\d+$/.test(text) ? Number(text) : text);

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
          normal: String(priceList.normal),
          peak: String(priceList.peak),
          weekend: String(priceList.weekend),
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
      : BANDS.filter((b) => rates[b.key] !== String(saved[b.key])).map((b) => ({
          ...b,
          from: formatVnd(saved[b.key]),
          to: /^\d+$/.test(rates[b.key]) ? formatVnd(Number(rates[b.key])) : rates[b.key],
        }));

  return (
    <section className="page wide">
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
              <p className="muted">{t.peakPeriod(saved.peakStart, saved.peakEnd)}</p>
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
                  <span>
                    <strong>{formatDate(h.date)}</strong>
                    {h.name !== null && ` – ${h.name}`}
                  </span>
                  <button
                    type="button"
                    className="button-ghost"
                    aria-label={t.remove(formatDate(h.date))}
                    onClick={() => {
                      setResult(null);
                      setConfirmRemove(h);
                    }}
                  >
                    {t.removeShort}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="stack"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setResult(null);
              askAdd();
            }}
          >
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
            <button type="submit" className="button-primary" disabled={busy}>
              {t.addHoliday}
            </button>
          </form>
        </section>
      </div>

      <ConfirmDialog
        title={t.confirmTitle}
        open={confirmRates}
        busy={busy}
        onClose={() => {
          setConfirmRates(false);
        }}
        onConfirm={() => void saveRates()}
      >
        {changes.length === 0 ? (
          <p>{t.noChange}</p>
        ) : (
          <ul>
            {changes.map((c) => (
              <li key={c.key}>{t.rateChange(c.label, c.from, c.to)}</li>
            ))}
          </ul>
        )}
        <p>{t.pricesEffect}</p>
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
