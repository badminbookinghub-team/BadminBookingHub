import type { ReactNode } from 'react';
import { vi } from '../i18n/vi';
import { Dialog } from './Dialog';

/** "State the effect, then confirm" step of UC-18 – UC-23; opens on the safe button. */
export function ConfirmDialog({
  title,
  open,
  busy = false,
  danger = false,
  confirmLabel = vi.admin.confirm,
  onConfirm,
  onClose,
  children,
}: {
  readonly title: string;
  readonly open: boolean;
  readonly busy?: boolean;
  readonly danger?: boolean;
  readonly confirmLabel?: string;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Dialog title={title} open={open} onClose={onClose}>
      {children}
      <div className="dialog-actions">
        <button type="button" className="button-secondary" data-autofocus onClick={onClose}>
          {vi.admin.back}
        </button>
        <button
          type="button"
          className={danger ? 'button-danger' : 'button-primary'}
          disabled={busy}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
