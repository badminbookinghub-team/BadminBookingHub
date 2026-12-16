import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { vi } from '../i18n/vi';
import { Icon } from './Icon';

const PHOTOS = {
  login: 'shuttle-net',
  register: 'court-four-players',
} as const;

/**
 * SCR-01 and SCR-02 (Penpot pages 03 and 04). Desktop: the photograph fills the left 620 px with the
 * brand on top and "Sân cầu lông đặt online" at the bottom; the form stands on the paper at the right.
 * Below 768 px: sign-in keeps the photograph as a 220 px band holding the title; registration has a
 * bar with a back link and the title instead. The photograph is a stand-in illustration (no alt).
 */
export function AuthFrame({
  variant,
  children,
}: {
  readonly variant: 'login' | 'register';
  readonly children: ReactNode;
}) {
  const photo = PHOTOS[variant];
  return (
    <div className={`auth auth-${variant}`}>
      <div className="auth-photo">
        <img
          src={`/assets/img/${photo}-800.webp`}
          srcSet={`/assets/img/${photo}-800.webp 800w, /assets/img/${photo}.webp 1600w`}
          sizes="(max-width: 767px) 100vw, 620px"
          alt=""
          width={800}
          height={533}
          decoding="async"
        />
        <a className="brand" href="/">
          <span className="brand-mark">
            <Icon name="court" size={22} />
          </span>
          {vi.appName}
        </a>
        <p className="auth-caption" aria-hidden="true">
          {vi.authPhotoLines[0]}
          <br />
          {vi.authPhotoLines[1]}
        </p>
      </div>
      <div className="auth-main">
        {variant === 'register' && (
          <>
            <Link className="auth-back" to="/login" aria-label={vi.authBack}>
              <Icon name="chevronLeft" size={24} />
            </Link>
            <span className="auth-bar-title" aria-hidden="true">
              {vi.register.title}
            </span>
          </>
        )}
        {children}
      </div>
    </div>
  );
}
