import { useEffect, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { homeOf, useSession } from '../../app/session';
import { AuthFrame } from '../../components/AuthFrame';
import { Banner } from '../../components/Banner';
import { focusFirstInvalid, PasswordField, TextField } from '../../components/fields';
import { usePageTitle } from '../../components/usePageTitle';
import { vi } from '../../i18n/vi';

type Outcome =
  | { readonly kind: 'none' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'locked'; readonly email: string; readonly until: Date }
  | { readonly kind: 'service' };

/** SCR-02 Log in (UC-02): A2 empty fields → A3 lock → A4 credentials; E1 service error. */
export function LoginScreen() {
  usePageTitle(vi.login.title);
  const { login } = useSession();
  const navigate = useNavigate();
  const form = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{
    email?: string | undefined;
    password?: string | undefined;
  }>({});
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'none' });
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const locked =
    outcome.kind === 'locked' &&
    outcome.email === email.trim().toLowerCase() &&
    outcome.until.getTime() > now;

  useEffect(() => {
    if (outcome.kind !== 'locked') return;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [outcome]);

  useEffect(() => {
    focusFirstInvalid(form.current);
  }, [errors]);

  const onSubmit = async (event: SyntheticEvent) => {
    event.preventDefault();
    const next: { email?: string | undefined; password?: string | undefined } = {};
    if (email.trim() === '') next.email = vi.login.emailRequired;
    if (password === '') next.password = vi.login.passwordRequired;
    setErrors(next);
    setOutcome({ kind: 'none' });
    if (next.email !== undefined || next.password !== undefined) return;
    setBusy(true);
    try {
      const user = await login(email, password);
      void navigate(homeOf(user), { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setOutcome({ kind: 'invalid' });
      } else if (error instanceof ApiError && error.status === 429) {
        setNow(Date.now());
        setOutcome({
          kind: 'locked',
          email: email.trim().toLowerCase(),
          until: error.lockedUntil ?? new Date(Date.now() + 15 * 60_000),
        });
      } else if (error instanceof ApiError && error.status === 400) {
        setErrors({ email: error.fields.email, password: error.fields.password });
      } else {
        setOutcome({ kind: 'service' });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame variant="login">
      <section className="auth-form">
        <h1>{vi.login.title}</h1>
        {outcome.kind === 'invalid' && (
          <Banner kind="error" title={vi.login.invalidTitle}>
            {vi.login.invalidHint}
          </Banner>
        )}
        {locked && (
          <Banner kind="warning" title={vi.login.lockedTitle}>
            {vi.login.lockedHint}
          </Banner>
        )}
        {outcome.kind === 'service' && <Banner kind="error" title={vi.login.serviceError} />}
        <form ref={form} noValidate onSubmit={(e) => void onSubmit(e)} className="stack">
          <TextField
            label={vi.login.email}
            type="email"
            autoComplete="email"
            value={email}
            error={errors.email}
            onChange={(e) => {
              setEmail(e.target.value);
            }}
          />
          <PasswordField
            label={vi.login.password}
            autoComplete="current-password"
            value={password}
            error={errors.password}
            className={outcome.kind === 'invalid' ? 'input-invalid' : undefined}
            onChange={(e) => {
              setPassword(e.target.value);
            }}
          />
          <button type="submit" className="button-primary" disabled={busy || locked}>
            {busy ? vi.login.submitting : vi.login.submit}
          </button>
        </form>
        <p className="auth-switch">
          {vi.login.noAccount} <Link to="/register">{vi.login.registerLink}</Link>
        </p>
      </section>
    </AuthFrame>
  );
}
