import { vi } from '../../i18n/vi';
import { StatusPage } from './StatusPage';

/** A role opening another role's page gets no data and a way home (SCR-02 row 9, AC-01.9). */
export function ForbiddenScreen() {
  return <StatusPage code="403" title={vi.forbidden.title} home={vi.forbidden.home} />;
}
