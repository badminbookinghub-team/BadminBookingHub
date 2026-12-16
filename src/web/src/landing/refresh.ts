/** Spec 20 §2: loads the landing page's facts from the public API. */
import { apiRequest } from '../api/client';
import type { CatalogCourt, PublicPolicy } from '../api/player';
import { applyFacts, courtFacts, policyFacts } from './facts';

/** Each request on its own: one that fails leaves its facts as shipped and never blocks the other. */
export async function refreshLandingFacts(root: ParentNode): Promise<void> {
  await Promise.allSettled([
    apiRequest<{ courts: CatalogCourt[] }>('GET', '/courts').then(({ courts }) => {
      applyFacts(root, courtFacts(courts));
    }),
    apiRequest<{ policy: PublicPolicy }>('GET', '/booking-policy').then(({ policy }) => {
      applyFacts(root, policyFacts(policy));
    }),
  ]);
}
