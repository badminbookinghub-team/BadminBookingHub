import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { vi } from '../i18n/vi';
import { Icon } from './Icon';

/**
 * Modal dialog on the native <dialog>: focus stays inside, Esc closes, focus starts on the
 * element marked `data-autofocus` (the safe button) and returns to the opener (PA3 §6.3 row 2).
 */
export function Dialog({
  title,
  subtitle,
  className,
  open,
  onClose,
  children,
}: {
  readonly title: string;
  /** A second line under the title, e.g. the court the dialog is about (Penpot page 06). */
  readonly subtitle?: string | undefined;
  /** Extra class on the dialog, for a wider one or screen-specific spacing. */
  readonly className?: string | undefined;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) {
      opener.current = document.activeElement;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
      if (opener.current instanceof HTMLElement) opener.current.focus();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={className === undefined ? 'dialog' : `dialog ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      {open && (
        <>
          <div className="dialog-head">
            <div>
              <h2 id={titleId}>{title}</h2>
              {subtitle !== undefined && <p className="dialog-subtitle">{subtitle}</p>}
            </div>
            <button
              type="button"
              className="dialog-close"
              aria-label={vi.dialog.close}
              onClick={onClose}
            >
              <Icon name="x" />
            </button>
          </div>
          {children}
        </>
      )}
    </dialog>
  );
}
