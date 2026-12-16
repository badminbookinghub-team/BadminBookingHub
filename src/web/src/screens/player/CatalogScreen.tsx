import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { playerApi, type CatalogCourt } from '../../api/player';
import { Banner } from '../../components/Banner';
import { Icon } from '../../components/Icon';
import { usePageTitle } from '../../components/usePageTitle';
import { formatVnd } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { photoOf } from '../../app/courtPhotos';

/** "80.000" large and "VND/giờ" small (Penpot court card); read together as "80.000 VND/giờ". */
function Rate({ amount }: { readonly amount: number }) {
  const [figure, currency] = formatVnd(amount).split(' ');
  return (
    <>
      <strong>{figure}</strong>{' '}
      <span className="rate-unit">
        {currency}
        {vi.catalog.perHour}
      </span>
    </>
  );
}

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
    <section className="page catalog">
      <h1>{t.title}</h1>
      {state.kind === 'loading' && <p role="status">{vi.loading}</p>}
      {state.kind === 'error' && (
        <>
          <Banner kind="error" title={t.loadError} />
          <button type="button" className="button-secondary retry-button" onClick={retry}>
            {t.retry}
          </button>
        </>
      )}
      {state.kind === 'ready' && state.courts.length === 0 && <p>{t.empty}</p>}
      {state.kind === 'ready' && state.courts.length > 0 && (
        <>
          <p className="page-meta">
            <strong>{t.count(state.courts.length)}</strong>
            <span>
              <Icon name="info" size={20} />
              {t.priceNote}
            </span>
          </p>
          <ul className="card-grid">
            {state.courts.map((court, index) => (
              <li key={court.id} className="card court-card">
                <div className="card-photo">
                  <img
                    src={`/assets/img/${photoOf(index)}-800.webp`}
                    alt=""
                    width={800}
                    height={530}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="tag">{court.surfaceType}</span>
                </div>
                <div className="card-body">
                  <h2>{court.name}</h2>
                  <dl className="facts">
                    <dt className="visually-hidden">{t.location}</dt>
                    <dd>
                      <Icon name="pin" />
                      {court.location}
                    </dd>
                    <dt className="visually-hidden">{t.capacityLabel}</dt>
                    <dd>
                      <Icon name="users" />
                      {t.capacity(court.capacity)}
                    </dd>
                    <dt className="visually-hidden">{t.hours}</dt>
                    <dd>
                      <Icon name="clock" />
                      {court.openTime} – {court.closeTime}
                    </dd>
                  </dl>
                  <p className="rates-title" aria-hidden="true">
                    {t.priceTitle}
                  </p>
                  <table className="rates">
                    <tbody>
                      <tr>
                        <th scope="row">
                          <span className="band band-normal">{t.normal}</span>
                        </th>
                        <td>
                          <Rate amount={court.rates.normal} />
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">
                          <span className="band band-peak">{t.peak}</span>
                        </th>
                        <td>
                          <Rate amount={court.rates.peak} />
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">
                          <span className="band band-weekend">{t.weekend}</span>
                        </th>
                        <td>
                          <Rate amount={court.rates.weekend} />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <Link
                    className="button-secondary"
                    to={`/availability?court=${encodeURIComponent(court.id)}`}
                    aria-label={`${t.viewAvailability} ${court.name}`}
                  >
                    {t.viewAvailability}
                    <Icon name="arrowRight" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
