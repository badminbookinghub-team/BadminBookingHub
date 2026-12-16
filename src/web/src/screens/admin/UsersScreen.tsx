import { useCallback, useEffect, useState } from 'react';
import { adminApi, type Account, type DeletionRequest, type NewAccount } from '../../api/admin';
import type { Role } from '../../api/auth';
import { ApiError } from '../../api/client';
import { Banner } from '../../components/Banner';
import { Icon } from '../../components/Icon';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { CheckboxField, PasswordField, SelectField, TextField } from '../../components/fields';
import { usePageTitle } from '../../components/usePageTitle';
import { formatDate } from '../../i18n/format';
import { vi } from '../../i18n/vi';

const t = vi.admin.users;
const ROLES: readonly Role[] = ['PLAYER', 'STAFF', 'ADMIN'];
const blank: NewAccount = {
  fullName: '',
  phone: '',
  email: '',
  password: '',
  role: 'STAFF',
  consent: false,
};

/** ISO instant → "DD/MM/YYYY HH:MM" in venue time (UTC+7, BR-36). */
const formatInstant = (iso: string): string => {
  const local = new Date(Date.parse(iso) + 7 * 3_600_000).toISOString();
  return `${formatDate(local.slice(0, 10))} ${local.slice(11, 16)}`;
};

/** SCR-12 User Account Management (UC-22) with the deletion-request tab (UC-24). */
export function UsersScreen() {
  usePageTitle(t.title);
  const [tab, setTab] = useState<'accounts' | 'requests'>('accounts');
  const [users, setUsers] = useState<readonly Account[] | null>(null);
  const [requests, setRequests] = useState<readonly DeletionRequest[] | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState<NewAccount | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [roleTarget, setRoleTarget] = useState<{ user: Account; role: Role } | null>(null);
  const [approveTarget, setApproveTarget] = useState<DeletionRequest | null>(null);

  const fetchAll = useCallback(() => {
    adminApi.users().then(
      ({ users: list }) => {
        setUsers(list);
      },
      () => undefined,
    );
    adminApi.deletionRequests().then(
      ({ requests: list }) => {
        setRequests(list);
      },
      () => undefined,
    );
  }, []);

  useEffect(fetchAll, [fetchAll]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await action();
      setResult({ ok: true, message: success });
    } catch (error) {
      setResult({ ok: false, message: error instanceof ApiError ? error.message : vi.network });
    } finally {
      setBusy(false);
      fetchAll();
    }
  };

  const create = async () => {
    if (creating === null) return;
    setBusy(true);
    try {
      await adminApi.createUser(creating);
      setCreating(null);
      setResult({ ok: true, message: t.created });
      fetchAll();
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) setErrors(error.fields);
      else {
        setCreating(null);
        setResult({ ok: false, message: error instanceof ApiError ? error.message : vi.network });
      }
    } finally {
      setBusy(false);
    }
  };

  const set = (patch: Partial<NewAccount>) => {
    if (creating !== null) setCreating({ ...creating, ...patch });
  };

  return (
    <section className="page wide users-page">
      <div className="page-head">
        <h1>{t.title}</h1>
        <button
          type="button"
          className="button-primary"
          onClick={() => {
            setErrors({});
            setResult(null);
            setCreating(blank);
          }}
        >
          {t.create}
        </button>
      </div>
      {result !== null && <Banner kind={result.ok ? 'success' : 'error'} title={result.message} />}
      <div className="tabs" role="tablist" aria-label={t.title}>
        {(['accounts', 'requests'] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`users-tab-${key}`}
            aria-selected={tab === key}
            aria-controls="users-panel"
            onClick={() => {
              setTab(key);
            }}
          >
            {t[key]}
          </button>
        ))}
      </div>
      <div id="users-panel" role="tabpanel" aria-labelledby={`users-tab-${tab}`}>
        {tab === 'accounts' && users !== null && (
          <table className="schedule users-table">
            <thead>
              <tr>
                <th scope="col">{t.fullName}</th>
                <th scope="col">{t.email}</th>
                <th scope="col">{t.phone}</th>
                <th scope="col">{t.role}</th>
                <th scope="col">{vi.admin.actions}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td data-label={t.fullName}>
                    <strong>{u.fullName}</strong>
                  </td>
                  <td data-label={t.email}>{u.email}</td>
                  <td data-label={t.phone}>{u.phone}</td>
                  <td data-label={t.role}>
                    <span>
                      <span className={`badge role-${u.role.toLowerCase()}`}>
                        <Icon name={u.role === 'ADMIN' ? 'shield' : 'user'} size={16} />
                        {t.roles[u.role]}
                      </span>
                    </span>
                  </td>
                  <td data-label={vi.admin.actions}>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="button-secondary"
                        aria-label={`${t.changeRole} ${u.email ?? ''}`}
                        onClick={() => {
                          setResult(null);
                          setRoleTarget({ user: u, role: u.role });
                        }}
                      >
                        {t.changeRole}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tab === 'requests' && requests !== null && requests.length === 0 && (
          <p className="empty">{t.noRequests}</p>
        )}
        {tab === 'requests' && requests !== null && requests.length > 0 && (
          <table className="schedule requests-table">
            <thead>
              <tr>
                <th scope="col">{t.fullName}</th>
                <th scope="col">{t.email}</th>
                <th scope="col">{t.phone}</th>
                <th scope="col">{t.requestedAt}</th>
                <th scope="col">{t.activeBookings}</th>
                <th scope="col">{vi.admin.actions}</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.userId}>
                  <td data-label={t.fullName}>
                    <strong>{r.fullName}</strong>
                  </td>
                  <td data-label={t.email}>{r.email}</td>
                  <td data-label={t.phone}>{r.phone}</td>
                  <td data-label={t.requestedAt}>{formatInstant(r.requestedAt)}</td>
                  <td data-label={t.activeBookings}>{r.activeBookings}</td>
                  <td data-label={vi.admin.actions}>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="button-danger"
                        aria-label={`${t.approve} ${r.email ?? ''}`}
                        onClick={() => {
                          setResult(null);
                          setApproveTarget(r);
                        }}
                      >
                        {t.approve}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Dialog
        title={t.createTitle}
        open={creating !== null}
        onClose={() => {
          setCreating(null);
        }}
      >
        {creating !== null && (
          <div className="stack">
            <TextField
              label={t.fullName}
              autoComplete="off"
              value={creating.fullName}
              error={errors.fullName}
              onChange={(e) => {
                set({ fullName: e.target.value });
              }}
            />
            <TextField
              label={t.phone}
              type="tel"
              inputMode="numeric"
              autoComplete="off"
              value={creating.phone}
              error={errors.phone}
              onChange={(e) => {
                set({ phone: e.target.value });
              }}
            />
            <TextField
              label={t.email}
              type="email"
              autoComplete="off"
              value={creating.email}
              error={errors.email}
              onChange={(e) => {
                set({ email: e.target.value });
              }}
            />
            <div>
              <PasswordField
                label={t.password}
                autoComplete="new-password"
                value={creating.password}
                error={errors.password}
                onChange={(e) => {
                  set({ password: e.target.value });
                }}
              />
              {errors.password === undefined && (
                <p className="field-hint">{vi.register.passwordHint}</p>
              )}
            </div>
            <SelectField
              label={t.role}
              value={creating.role}
              error={errors.role}
              onChange={(e) => {
                set({ role: e.target.value as Role });
              }}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t.roles[r]}
                </option>
              ))}
            </SelectField>
            {creating.role === 'PLAYER' && (
              <CheckboxField
                label={t.consent}
                checked={creating.consent}
                error={errors.consent}
                onChange={(e) => {
                  set({ consent: e.target.checked });
                }}
              />
            )}
          </div>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="button-secondary"
            data-autofocus
            onClick={() => {
              setCreating(null);
            }}
          >
            {vi.admin.back}
          </button>
          <button
            type="button"
            className="button-primary"
            disabled={busy}
            onClick={() => void create()}
          >
            {vi.admin.save}
          </button>
        </div>
      </Dialog>

      <ConfirmDialog
        title={t.changeRoleTitle}
        className="role-dialog"
        open={roleTarget !== null}
        busy={busy}
        onClose={() => {
          setRoleTarget(null);
        }}
        onConfirm={() => {
          if (roleTarget === null) return;
          const { user, role } = roleTarget;
          setRoleTarget(null);
          void run(() => adminApi.changeRole(user.id, role), t.roleSaved);
        }}
      >
        {roleTarget !== null && (
          <div className="stack">
            <p>
              <strong>{roleTarget.user.email}</strong> · {t.currentRole}:{' '}
              {t.roles[roleTarget.user.role]}
            </p>
            <SelectField
              label={t.newRole}
              value={roleTarget.role}
              onChange={(e) => {
                setRoleTarget({ ...roleTarget, role: e.target.value as Role });
              }}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t.roles[r]}
                </option>
              ))}
            </SelectField>
            <p className="muted">{t.roleEffect}</p>
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        title={t.approveTitle}
        className="approve-dialog"
        open={approveTarget !== null}
        danger
        busy={busy}
        confirmLabel={t.approve}
        onClose={() => {
          setApproveTarget(null);
        }}
        onConfirm={() => {
          if (approveTarget === null) return;
          const id = approveTarget.userId;
          setApproveTarget(null);
          void run(() => adminApi.approveDeletion(id), t.approved);
        }}
      >
        <div className="account-summary">
          <p className="account-summary-name">{approveTarget?.fullName}</p>
          <p>
            {approveTarget?.email} · {approveTarget?.phone}
          </p>
        </div>
        <p className="danger-note">
          <Icon name="alert" size={20} />
          <span>{t.approveText}</span>
        </p>
      </ConfirmDialog>
    </section>
  );
}
