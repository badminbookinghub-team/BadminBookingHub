import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { playerApi } from '../../api/player';
import { useSession } from '../../app/session';
import { Banner } from '../../components/Banner';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { initials } from '../../app/initials';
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
    <section className="page account-page">
      <h1>{t.title}</h1>
      {result !== null && <Banner kind={result.ok ? 'success' : 'error'} title={result.message} />}
      <div className="account-layout">
        <div className="profile-card">
          <h2 className="visually-hidden">{t.info}</h2>
          <div className="profile-head">
            <span className="profile-avatar" aria-hidden="true">
              {initials(user?.fullName ?? null)}
            </span>
            <div>
              <p className="profile-name">
                <span className="visually-hidden">{t.fullName}: </span>
                {user?.fullName}
              </p>
              {user !== undefined && user !== null && (
                <p className="profile-role">{vi.admin.users.roles[user.role]}</p>
              )}
            </div>
          </div>
          <dl className="profile-facts">
            <div>
              <dt>{t.phone}</dt>
              <dd>{user?.phone}</dd>
            </div>
            <div>
              <dt>{t.email}</dt>
              <dd>{user?.email}</dd>
            </div>
          </dl>
        </div>
        <div className="account-actions">
          <button
            type="button"
            className="button-secondary"
            onClick={() => {
              void logout().finally(() => {
                void navigate('/login');
              });
            }}
          >
            <Icon name="logout" />
            {vi.nav.logout}
          </button>
          <h2 className="account-subhead">{t.personalData}</h2>
          <button
            type="button"
            className="button-ghost delete-request"
            onClick={() => {
              setResult(null);
              setOpen(true);
            }}
          >
            <Icon name="trash" />
            {t.deleteRequest}
          </button>
        </div>
      </div>
      <Dialog
        title={t.dialogTitle}
        open={open}
        onClose={() => {
          setOpen(false);
        }}
      >
        <p className="dialog-text">{t.dialogText}</p>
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
