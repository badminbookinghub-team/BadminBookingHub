import { vi } from '../../i18n/vi';
import { StatusPage } from './StatusPage';

/** Unknown address (D-29). */
export function NotFoundScreen() {
  return <StatusPage code="404" title={vi.notFound.title} home={vi.notFound.home} />;
}
