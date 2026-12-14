import type { ReactNode } from 'react';
import { vi } from '../i18n/vi';

export type BannerKind = 'error' | 'warning' | 'info' | 'success';

const ICON: Readonly<Record<BannerKind, string>> = {
  error: '⛔',
  warning: '⚠️',
  info: 'ℹ️',
  success: '✅',
};

/** Result banner with icon and title, announced by screen readers (PA3 §6.3 rows 1, 3). */
export function Banner({
  kind,
  title,
  children,
}: {
  readonly kind: BannerKind;
  readonly title: string;
  readonly children?: ReactNode;
}) {
  return (
    <div className={`banner banner-${kind}`} role="alert">
      <span className="banner-icon" aria-hidden="true">
        {ICON[kind]}
      </span>
      <div>
        <p className="banner-title">
          <span className="visually-hidden">{vi.banner[kind]}: </span>
          {title}
        </p>
        {children !== undefined && <div className="banner-body">{children}</div>}
      </div>
    </div>
  );
}
