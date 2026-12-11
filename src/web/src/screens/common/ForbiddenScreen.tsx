import { Link } from 'react-router';
import { homeOf, useSession } from '../../app/session';
import { Banner } from '../../components/Banner';
import { usePageTitle } from '../../components/usePageTitle';
import { vi } from '../../i18n/vi';

/** A role opening another role's page gets no data and a way home (SCR-02 row 9, AC-01.9). */
export function ForbiddenScreen() {
  usePageTitle(vi.forbidden.title);
  const { user } = useSession();
  return (
    <section className="page narrow">
      <Banner kind="error" title={vi.forbidden.title} />
      <Link className="button-primary" to={homeOf(user ?? null)}>
        {vi.forbidden.home}
      </Link>
    </section>
  );
}
