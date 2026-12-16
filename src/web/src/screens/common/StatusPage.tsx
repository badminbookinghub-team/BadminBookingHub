import { Link } from 'react-router';
import { homeOf, useSession } from '../../app/session';
import { usePageTitle } from '../../components/usePageTitle';

/**
 * The 403 and 404 pages (Penpot page 07): the status code on a half court, the message, and a way
 * back to the home of the signed-in role.
 */
export function StatusPage({
  code,
  title,
  home,
}: {
  readonly code: string;
  readonly title: string;
  readonly home: string;
}) {
  usePageTitle(title);
  const { user } = useSession();
  return (
    <section className="page status-page">
      <div className="status-court" aria-hidden="true">
        <span>{code}</span>
      </div>
      <h1>{title}</h1>
      <Link className="button-primary" to={homeOf(user ?? null)}>
        {home}
      </Link>
    </section>
  );
}
