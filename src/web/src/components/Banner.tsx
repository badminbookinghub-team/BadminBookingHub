import type { ReactNode } from 'react';
import { vi } from '../i18n/vi';
import { Icon, type IconName } from './Icon';

export type BannerKind = 'error' | 'warning' | 'info' | 'success';

const ICON: Readonly<Record<BannerKind, IconName>> = {
  error: 'xCircle',
  warning: 'alert',
  info: 'info',
  success: 'checkCircle',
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
      <span className="banner-icon">
        <Icon name={ICON[kind]} />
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
