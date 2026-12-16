import { useEffect, useState } from 'react';
import { adminApi, type PolicySettings } from '../../api/admin';
import { ApiError } from '../../api/client';
import { Banner } from '../../components/Banner';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { focusFirstInvalid, TextField } from '../../components/fields';
import { Icon, type IconName } from '../../components/Icon';
import { usePageTitle } from '../../components/usePageTitle';
import { vi } from '../../i18n/vi';

const t = vi.admin.policies;
type Key = keyof PolicySettings;
type Values = Record<Key, string>;

/** Hours shown with the Vietnamese decimal comma; minutes on the API (D-21). */
const toHours = (minutes: number): string => String(minutes / 60).replace('.', ',');
const parse = (text: string): number | null => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() === '' || Number.isNaN(n) ? null : n;
};

const FIELDS: readonly { key: Key; label: string; icon: IconName }[] = [
  { key: 'advanceWindowDays', label: t.advance, icon: 'calendar' },
  { key: 'quotaMinutes', label: t.quota, icon: 'clock' },
  { key: 'cancellationDeadlineMinutes', label: t.deadline, icon: 'xCircle' },
];

const display = (s: PolicySettings): Values => ({
  advanceWindowDays: String(s.advanceWindowDays),
  quotaMinutes: toHours(s.quotaMinutes),
  cancellationDeadlineMinutes: toHours(s.cancellationDeadlineMinutes),
});

/** SCR-13 Booking Policies (UC-23): N in days, quota and deadline in hours. */
export function PoliciesScreen() {
  usePageTitle(t.title);
  const [current, setCurrent] = useState<PolicySettings | null>(null);
  const [values, setValues] = useState<Values | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    adminApi.settings().then(
      ({ settings }) => {
        setCurrent(settings);
        setValues(display(settings));
      },
      () => {
        setResult({ ok: false, message: vi.network });
      },
    );
  }, []);

  useEffect(() => {
    focusFirstInvalid(document.querySelector('form.policies'));
  }, [errors]);

  if (current === null || values === null) {
    return (
      <section className="page wide policies-page">
        <h1>{t.title}</h1>
        {result !== null ? (
          <Banner kind="error" title={result.message} />
        ) : (
          <p role="status">{vi.loading}</p>
        )}
      </section>
    );
  }

  /** Days as typed; hours → minutes, rounded to whole minutes. */
  const payload = (): Record<Key, unknown> => {
    const n = (k: Key) => parse(values[k]);
    const days = n('advanceWindowDays');
    const quota = n('quotaMinutes');
    const deadline = n('cancellationDeadlineMinutes');
    return {
      advanceWindowDays: days,
      quotaMinutes: quota === null ? null : Math.round(quota * 60),
      cancellationDeadlineMinutes: deadline === null ? null : Math.round(deadline * 60),
    };
  };

  const submit = () => {
    setResult(null);
    const missing: Partial<Record<Key, string>> = {};
    for (const f of FIELDS)
      if (parse(values[f.key]) === null) missing[f.key] = vi.admin.numberRequired;
    setErrors(missing);
    if (Object.keys(missing).length === 0) setConfirming(true);
  };

  const save = async () => {
    setConfirming(false);
    setBusy(true);
    try {
      const { settings } = await adminApi.saveSettings(payload());
      setCurrent(settings);
      setValues(display(settings));
      setErrors({});
      setResult({ ok: true, message: t.saved });
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) setErrors(error.fields);
      else
        setResult({ ok: false, message: error instanceof ApiError ? error.message : vi.network });
    } finally {
      setBusy(false);
    }
  };

  const shown = display(current);

  return (
    <section className="page wide policies-page">
      <h1>{t.title}</h1>
      {result !== null && <Banner kind={result.ok ? 'success' : 'error'} title={result.message} />}
      <form
        className="panel policies"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {FIELDS.map((f) => (
          <div key={f.key} className="policy-row">
            <Icon name={f.icon} size={24} />
            <TextField
              label={f.label}
              inputMode="decimal"
              value={values[f.key]}
              error={errors[f.key]}
              onChange={(e) => {
                setValues({ ...values, [f.key]: e.target.value });
              }}
            />
          </div>
        ))}
        <button type="submit" className="button-primary" disabled={busy}>
          {vi.admin.save}
        </button>
      </form>
      <ConfirmDialog
        title={t.confirmTitle}
        className="policies-dialog"
        open={confirming}
        busy={busy}
        onClose={() => {
          setConfirming(false);
        }}
        onConfirm={() => void save()}
      >
        <table className="compare">
          <thead>
            <tr>
              <th scope="col" />
              <th scope="col">{t.current}</th>
              <th scope="col">{t.next}</th>
            </tr>
          </thead>
          <tbody>
            {FIELDS.map((f) => (
              <tr key={f.key} className={shown[f.key] === values[f.key].trim() ? '' : 'changed'}>
                <th scope="row">{f.label}</th>
                <td>
                  {shown[f.key] === values[f.key].trim() ? shown[f.key] : <del>{shown[f.key]}</del>}
                </td>
                <td>{values[f.key].trim()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="dialog-text">{t.effect}</p>
      </ConfirmDialog>
    </section>
  );
}
