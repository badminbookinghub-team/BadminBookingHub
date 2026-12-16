import type { ReactNode } from 'react';
import { vi } from '../i18n/vi';

/**
 * SCR-01 and SCR-02 (Penpot pages 03 and 04): the form card next to a photograph of the hall.
 * The photograph is a stand-in illustration, cropped to its frame; below 1024 px it becomes a band.
 */
export function AuthFrame({ children }: { readonly children: ReactNode }) {
  return (
    <div className="auth-layout">
      <figure className="auth-photo">
        <img
          src="/assets/img/shuttle-net-800.webp"
          srcSet="/assets/img/shuttle-net-800.webp 800w, /assets/img/shuttle-net.webp 1600w"
          sizes="(max-width: 1023px) 100vw, 40vw"
          alt=""
          width={800}
          height={533}
          decoding="async"
        />
        <figcaption>{vi.authPhoto}</figcaption>
      </figure>
      {children}
    </div>
  );
}
