import { useEffect } from 'react';
import { pageTitle } from '../i18n/vi';

/** Each screen names the page, because the SPA never loads a new page (PA3 §6.3 row 5). */
export function usePageTitle(screen: string): void {
  useEffect(() => {
    document.title = pageTitle(screen);
  }, [screen]);
}
