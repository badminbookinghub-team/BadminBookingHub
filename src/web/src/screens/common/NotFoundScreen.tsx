import { Link } from 'react-router';
import { homeOf, useSession } from '../../app/session';
import { usePageTitle } from '../../components/usePageTitle';
import { vi } from '../../i18n/vi';

/** Unknown address (D-29). */
export function NotFoundScreen() {
  usePageTitle(vi.notFound.title);
  const { user } = useSession();
  return (
    <section className="page narrow">
      <h1>{vi.notFound.title}</h1>
      <Link className="button-primary" to={homeOf(user ?? null)}>
        {vi.notFound.home}
      </Link>
    </section>
  );
}
