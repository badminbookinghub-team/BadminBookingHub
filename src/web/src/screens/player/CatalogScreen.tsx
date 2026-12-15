import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { playerApi, type CatalogCourt } from '../../api/player';
import { Banner } from '../../components/Banner';
import { usePageTitle } from '../../components/usePageTitle';
import { formatVnd } from '../../i18n/format';
import { vi } from '../../i18n/vi';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error' }
  | { readonly kind: 'ready'; readonly courts: readonly CatalogCourt[] };

/** SCR-03 Court Catalog (UC-04): active courts with hours and current rates; never partial. */
export function CatalogScreen() {
  const t = vi.catalog;
  usePageTitle(t.title);
  const [state, setState] = useState<State>({ kind: 'loading' });

  const fetchCatalog = useCallback(() => {
    playerApi.courts().then(
      ({ courts }) => {
        setState({ kind: 'ready', courts });
      },
      () => {
        setState({ kind: 'error' });
      },
    );
  }, []);

  useEffect(fetchCatalog, [fetchCatalog]);

  const retry = () => {
    setState({ kind: 'loading' });
    fetchCatalog();
  };

  return (
    <section className="page">
      <h1>{t.title}</h1>
      {state.kind === 'loading' && <p role="status">{vi.loading}</p>}
      {state.kind === 'error' && (
        <Banner kind="error" title={t.loadError}>
          <button type="button" className="button-secondary" onClick={retry}>
            {t.retry}
          </button>
        </Banner>
      )}
      {state.kind === 'ready' && state.courts.length === 0 && <p>{t.empty}</p>}
      {state.kind === 'ready' && state.courts.length > 0 && (
        <>
          <p className="muted">
            {t.count(state.courts.length)} · {t.priceNote}
          </p>
          <ul className="card-grid">
            {state.courts.map((court) => (
              <li key={court.id} className="card">
                <div className="card-head">
                  <h2>{court.name}</h2>
                  <span className="tag">{court.surfaceType}</span>
                </div>
                <dl className="details compact">
                  <dt>{t.location}</dt>
                  <dd>
                    {court.location} · {t.capacity(court.capacity)}
                  </dd>
                  <dt>{t.hours}</dt>
                  <dd>
                    {court.openTime} – {court.closeTime}
                  </dd>
                </dl>
                <table className="rates">
                  <tbody>
                    <tr>
                      <th scope="row">{t.normal}</th>
                      <td>
                        {formatVnd(court.rates.normal)}
                        {t.perHour}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">{t.peak}</th>
                      <td>
                        {formatVnd(court.rates.peak)}
                        {t.perHour}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">{t.weekend}</th>
                      <td>
                        {formatVnd(court.rates.weekend)}
                        {t.perHour}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <Link
                  className="button-primary"
                  to={`/availability?court=${encodeURIComponent(court.id)}`}
                  aria-label={`${t.viewAvailability} ${court.name}`}
                >
                  {t.viewAvailability}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
