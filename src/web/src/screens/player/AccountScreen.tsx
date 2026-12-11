import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { playerApi } from '../../api/player';
import { useSession } from '../../app/session';
import { Banner } from '../../components/Banner';
import { Dialog } from '../../components/Dialog';
import { usePageTitle } from '../../components/usePageTitle';
import { vi } from '../../i18n/vi';

/** SCR-07 My Account: own data, deletion request (UC-24) and Log out (UC-03). */
export function AccountScreen() {
  const t = vi.account;
  usePageTitle(t.title);
  const { user, logout } = useSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const send = async () => {
    setBusy(true);
    try {
      await playerApi.requestDeletion();
      setResult({ ok: true, message: t.sent });
    } catch (error) {
      setResult({
        ok: false,
        message: error instanceof ApiError && error.status === 400 ? error.message : t.error,
      });
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };

  return (
    <section className="page narrow">
      <h1>{t.title}</h1>
      {result !== null && <Banner kind={result.ok ? 'success' : 'error'} title={result.message} />}
      <h2>{t.info}</h2>
      <dl className="details">
        <dt>{t.fullName}</dt>
        <dd>{user?.fullName}</dd>
        <dt>{t.phone}</dt>
        <dd>{user?.phone}</dd>
        <dt>{t.email}</dt>
        <dd>{user?.email}</dd>
      </dl>
      <div className="actions">
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            setResult(null);
            setOpen(true);
          }}
        >
          {t.deleteRequest}
        </button>
        <button
          type="button"
          className="button-primary"
          onClick={() => {
            void logout().finally(() => {
              void navigate('/login');
            });
          }}
        >
          {vi.nav.logout}
        </button>
      </div>
      <Dialog
        title={t.dialogTitle}
        open={open}
        onClose={() => {
          setOpen(false);
        }}
      >
        <p>{t.dialogText}</p>
        <div className="dialog-actions">
          <button
            type="button"
            className="button-secondary"
            data-autofocus
            onClick={() => {
              setOpen(false);
            }}
          >
            {vi.dialog.back}
          </button>
          <button
            type="button"
            className="button-danger"
            disabled={busy}
            onClick={() => void send()}
          >
            {t.send}
          </button>
        </div>
      </Dialog>
    </section>
  );
}
