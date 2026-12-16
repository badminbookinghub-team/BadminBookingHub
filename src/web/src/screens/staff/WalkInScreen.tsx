import { useEffect, useMemo, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../api/client';
import { playerApi, type CatalogCourt, type PublicPolicy, type Quote } from '../../api/player';
import { staffApi, type WalkInRequest } from '../../api/staff';
import { Banner } from '../../components/Banner';
import { CheckboxField, focusFirstInvalid, SelectField, TextField } from '../../components/fields';
import { Icon } from '../../components/Icon';
import { usePageTitle } from '../../components/usePageTitle';
import { formatDate, formatDuration, formatVnd, fromMinutes, toMinutes } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { venueClock } from '../player/venueClock';

type Field = 'fullName' | 'phone' | 'consent';

/** :00/:30 starts from max(open, now rounded up) to close − 60 min (BR-01, BR-12, AC-07.14). */
function startOptions(court: CatalogCourt | undefined, policy: PublicPolicy | null): string[] {
  if (court === undefined || policy === null) return [];
  const now = venueClock(policy)().minutes;
  const first = Math.max(toMinutes(court.openTime), Math.ceil(now / 30) * 30);
  const result: string[] = [];
  for (let m = first; m + policy.minDurationMinutes <= toMinutes(court.closeTime); m += 30) {
    result.push(fromMinutes(m));
  }
  return result;
}

/**
 * D-41: SCR-04 sends a Staff or Admin selection here as `?court=&start=&minutes=`. A value the form
 * can no longer offer — an unknown court, a start that has passed — is dropped, leaving that field
 * to be picked by hand. The customer is always typed in here.
 */
function selectionOf(
  query: URLSearchParams,
  policy: PublicPolicy,
  courts: readonly CatalogCourt[],
): { courtId: string; start: string; minutes: string } | null {
  const court = courts.find((c) => c.id === query.get('court'));
  if (court === undefined) return null;
  const start = query.get('start') ?? '';
  if (!startOptions(court, policy).includes(start)) {
    return { courtId: court.id, start: '', minutes: '' };
  }
  const minutes = query.get('minutes') ?? '';
  if (!durationOptions(court, start, policy).includes(Number(minutes))) {
    return { courtId: court.id, start, minutes: '' };
  }
  return { courtId: court.id, start, minutes };
}

function durationOptions(
  court: CatalogCourt | undefined,
  start: string,
  policy: PublicPolicy | null,
): number[] {
  if (court === undefined || start === '' || policy === null) return [];
  const result: number[] = [];
  for (
    let d = policy.minDurationMinutes;
    toMinutes(start) + d <= toMinutes(court.closeTime);
    d += policy.slotMinutes
  ) {
    result.push(d);
  }
  return result;
}

/** SCR-09 Walk-in Booking (UC-15): today only, start ≥ now, created Checked-in. */
export function WalkInScreen() {
  const t = vi.walkIn;
  usePageTitle(t.title);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const query = useRef(params);
  const form = useRef<HTMLFormElement>(null);
  const [policy, setPolicy] = useState<PublicPolicy | null>(null);
  const [courts, setCourts] = useState<readonly CatalogCourt[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [courtId, setCourtId] = useState('');
  const [start, setStart] = useState('');
  const [minutes, setMinutes] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string | undefined>>>({});
  const [banner, setBanner] = useState<{ kind: 'error' | 'warning'; message: string } | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([playerApi.policy(), playerApi.courts()]).then(
      ([p, c]) => {
        setPolicy(p.policy);
        setCourts(c.courts);
        // The query is the selection SCR-04 sent, read once as the screen opened with it.
        const sent = selectionOf(query.current, p.policy, c.courts);
        if (sent === null) return;
        setCourtId(sent.courtId);
        setStart(sent.start);
        setMinutes(sent.minutes);
      },
      () => {
        setLoadError(true);
      },
    );
  }, []);

  useEffect(() => {
    focusFirstInvalid(form.current);
  }, [errors]);

  const court = courts.find((c) => c.id === courtId);
  const today = policy?.today ?? '';

  const starts = useMemo(() => startOptions(court, policy), [court, policy]);
  const durations = useMemo(() => durationOptions(court, start, policy), [court, start, policy]);

  const request = (): WalkInRequest => ({
    courtId,
    date: today,
    startTime: start,
    endTime: start === '' || minutes === '' ? '' : fromMinutes(toMinutes(start) + Number(minutes)),
    customer: { fullName, phone, consent },
  });

  /** Any change invalidates the summary (SCR-09 row 8). */
  const changed =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setQuote(null);
      setBanner(null);
    };

  const fail = (error: unknown) => {
    if (error instanceof ApiError && error.status === 400) {
      const fields = error.fields as Partial<Record<Field, string>>;
      setErrors({ fullName: fields.fullName, phone: fields.phone, consent: fields.consent });
      // Customer errors come first (D-27); a time-rule message without a field goes to the banner.
      const ruleMessage = Object.values(error.fields).includes(error.message)
        ? null
        : error.message;
      setBanner(ruleMessage === null ? null : { kind: 'error', message: ruleMessage });
    } else if (error instanceof ApiError && error.status !== 401) {
      setBanner({ kind: 'error', message: error.message });
    } else if (!(error instanceof ApiError)) {
      setBanner({ kind: 'error', message: vi.network });
    }
  };

  const preview = async (event: SyntheticEvent) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    setBanner(null);
    try {
      setQuote((await staffApi.quoteWalkIn(request())).quote);
    } catch (error) {
      setQuote(null);
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    if (quote === null) return;
    setBusy(true);
    try {
      await staffApi.createWalkIn(request(), quote.totalPriceVnd);
      void navigate(`/front-desk?date=${today}`, { state: { message: vi.schedule.walkInCreated } });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PRICE_CHANGED') {
        setQuote({ ...quote, totalPriceVnd: error.currentPriceVnd ?? quote.totalPriceVnd });
        setBanner({ kind: 'warning', message: vi.confirm.priceChanged });
      } else {
        setQuote(null);
        fail(error);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="page wide walk-in-page">
      <Link className="back-link" to="/front-desk">
        <Icon name="chevronLeft" size={20} />
        {t.back}
      </Link>
      <h1>{t.title}</h1>
      {loadError && <Banner kind="error" title={vi.catalog.loadError} />}
      {banner !== null && <Banner kind={banner.kind} title={banner.message} />}
      <div className="walk-in-layout">
        <form
          ref={form}
          noValidate
          className="stack walk-in-form"
          onSubmit={(e) => void preview(e)}
        >
          <div className="field">
            <span className="field-label" id="walk-in-date">
              {t.date}
            </span>
            <p className="readonly-value" aria-labelledby="walk-in-date">
              {today === '' ? '' : t.today(formatDate(today))}
            </p>
          </div>
          <div className="two-columns">
            <SelectField
              label={t.court}
              value={courtId}
              required
              onChange={(e) => {
                changed(setCourtId)(e.target.value);
                setStart('');
                setMinutes('');
              }}
            >
              <option value="">{t.choose}</option>
              {courts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.openTime}–{c.closeTime})
                </option>
              ))}
            </SelectField>
            <SelectField
              label={t.start}
              value={start}
              required
              disabled={court === undefined}
              error={court !== undefined && starts.length === 0 ? t.noStart : undefined}
              onChange={(e) => {
                changed(setStart)(e.target.value);
                setMinutes('');
              }}
            >
              <option value="">{t.choose}</option>
              {starts.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="two-columns">
            <SelectField
              label={t.duration}
              value={minutes}
              required
              disabled={start === ''}
              onChange={(e) => {
                changed(setMinutes)(e.target.value);
              }}
            >
              <option value="">{t.choose}</option>
              {durations.map((d) => (
                <option key={d} value={String(d)}>
                  {formatDuration(d)}
                </option>
              ))}
            </SelectField>
          </div>
          <hr className="form-divider" />
          <TextField
            label={t.fullName}
            autoComplete="off"
            value={fullName}
            error={errors.fullName}
            onChange={(e) => {
              changed(setFullName)(e.target.value);
            }}
          />
          <TextField
            label={t.phone}
            type="tel"
            inputMode="numeric"
            autoComplete="off"
            value={phone}
            error={errors.phone}
            onChange={(e) => {
              changed(setPhone)(e.target.value);
            }}
          />
          <CheckboxField
            label={t.consent}
            checked={consent}
            error={errors.consent}
            onChange={(e) => {
              changed(setConsent)(e.target.checked);
            }}
          />
          <button
            type="submit"
            className="button-secondary preview-button"
            disabled={busy || courtId === '' || start === '' || minutes === ''}
          >
            {busy && quote === null ? t.previewing : t.preview}
          </button>
        </form>
        {quote !== null && (
          <section className="walk-in-price" aria-label={t.priceTitle}>
            <div className="walk-in-price-top">
              <h2>{t.priceTitle}</h2>
              <p>
                {quote.courtName} ·{' '}
                {quote.date === today ? t.today(formatDate(quote.date)) : formatDate(quote.date)}
              </p>
              <p className="walk-in-time">
                {quote.startTime}–{quote.endTime}
              </p>
              <p className="walk-in-duration">{formatDuration(quote.durationMinutes)}</p>
            </div>
            <div className="walk-in-price-bottom">
              <p className="walk-in-total">
                <span>{t.total}</span>
                <strong>{formatVnd(quote.totalPriceVnd)}</strong>
              </p>
              <p className="walk-in-note">
                <Icon name="info" size={18} />
                {t.noDeposit}
              </p>
              <button
                type="button"
                className="button-primary"
                disabled={busy}
                onClick={() => void create()}
              >
                {busy ? t.submitting : t.submit}
              </button>
            </div>
          </section>
        )}
      </div>
    </section>
  );
}
