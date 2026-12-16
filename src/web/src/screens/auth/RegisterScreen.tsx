import { useEffect, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import { playerApi, type RegisteredUser } from '../../api/player';
import { AuthFrame } from '../../components/AuthFrame';
import { Banner } from '../../components/Banner';
import { Icon } from '../../components/Icon';
import { Dialog } from '../../components/Dialog';
import {
  CheckboxField,
  focusFirstInvalid,
  PasswordField,
  TextField,
} from '../../components/fields';
import { usePageTitle } from '../../components/usePageTitle';
import { vi } from '../../i18n/vi';

type Field = 'fullName' | 'phone' | 'email' | 'password' | 'consent';
type Errors = Partial<Record<Field, string>>;

/** SCR-01 Register (UC-01). The API owns the rules; the form only pre-checks empty fields. */
export function RegisterScreen() {
  usePageTitle(vi.register.title);
  const t = vi.register;
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState({ fullName: '', phone: '', email: '', password: '' });
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [serviceError, setServiceError] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [created, setCreated] = useState<RegisteredUser | null>(null);

  useEffect(() => {
    focusFirstInvalid(form.current);
  }, [errors]);

  const set = (field: keyof typeof values) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
  };

  const onSubmit = async (event: SyntheticEvent) => {
    event.preventDefault();
    setServiceError(false);
    const empty: Errors = {};
    if (values.fullName.trim() === '') empty.fullName = t.fullNameRequired;
    if (values.phone.trim() === '') empty.phone = t.phoneInvalid;
    if (values.email.trim() === '') empty.email = t.emailRequired;
    if (values.password === '') empty.password = t.passwordRequired;
    if (!consent) empty.consent = t.consentRequired;
    if (Object.keys(empty).length > 0) {
      setErrors(empty);
      return;
    }
    setBusy(true);
    try {
      const { user } = await playerApi.register({ ...values, consent });
      setErrors({});
      setCreated(user);
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) setErrors(error.fields);
      else setServiceError(true);
    } finally {
      setBusy(false);
    }
  };

  if (created !== null) {
    return (
      <AuthFrame variant="register">
        <section className="auth-form register-done">
          <span className="success-mark" aria-hidden="true">
            <Icon name="check" size={32} />
          </span>
          <h1 role="status">{t.successTitle}</h1>
          <div className="account-card">
            <dl>
              <div>
                <dt>{t.fullName}</dt>
                <dd>{created.fullName}</dd>
              </div>
              <div>
                <dt>{t.phone}</dt>
                <dd>{created.phone}</dd>
              </div>
              <div>
                <dt>{t.email}</dt>
                <dd>{created.email}</dd>
              </div>
            </dl>
            <p className="consent-recorded">
              <Icon name="checkCircle" size={18} />
              {t.consentRecorded}
            </p>
          </div>
          <p>{t.notLoggedIn}</p>
          <div className="actions stacked">
            <Link className="button-primary" to="/login">
              {t.goLogin}
            </Link>
            <Link className="button-secondary" to="/courts">
              {t.goCourts}
            </Link>
          </div>
        </section>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame variant="register">
      <section className="auth-form">
        <h1>{t.title}</h1>
        {serviceError && <Banner kind="error" title={t.serviceError} />}
        <form ref={form} noValidate className="stack" onSubmit={(e) => void onSubmit(e)}>
          <TextField
            label={t.fullName}
            autoComplete="name"
            value={values.fullName}
            error={errors.fullName}
            onChange={set('fullName')}
          />
          <div className="field-row">
            <TextField
              label={t.phone}
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              value={values.phone}
              error={errors.phone}
              onChange={set('phone')}
            />
            <TextField
              label={t.email}
              type="email"
              autoComplete="email"
              value={values.email}
              error={errors.email}
              onChange={set('email')}
            />
          </div>
          <div>
            <PasswordField
              label={t.password}
              autoComplete="new-password"
              value={values.password}
              error={errors.password}
              onChange={set('password')}
            />
            {errors.password === undefined && <p className="field-hint">{t.passwordHint}</p>}
          </div>
          <CheckboxField
            checked={consent}
            error={errors.consent}
            onChange={(e) => {
              setConsent(e.target.checked);
            }}
            label={
              <>
                {t.consentBefore}
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    setPolicyOpen(true);
                  }}
                >
                  {t.policyLink}
                </button>
              </>
            }
          />
          <button type="submit" className="button-primary" disabled={busy}>
            {busy ? t.submitting : t.submit}
          </button>
        </form>
        <p className="auth-switch">
          {t.haveAccount} <Link to="/login">{vi.login.submit}</Link>
        </p>
        <Dialog
          title={t.policyTitle}
          open={policyOpen}
          onClose={() => {
            setPolicyOpen(false);
          }}
        >
          <p>{t.policyText}</p>
          <div className="dialog-actions">
            <button
              type="button"
              className="button-primary"
              data-autofocus
              onClick={() => {
                setPolicyOpen(false);
              }}
            >
              {t.close}
            </button>
          </div>
        </Dialog>
      </section>
    </AuthFrame>
  );
}
