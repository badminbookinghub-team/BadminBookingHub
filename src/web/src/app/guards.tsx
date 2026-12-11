import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import type { Role } from '../api/auth';
import { vi } from '../i18n/vi';
import { ForbiddenScreen } from '../screens/common/ForbiddenScreen';
import { homeOf, useSession } from './session';

function Loading() {
  return <p role="status">{vi.loading}</p>;
}

/** Guest → SCR-02 (UC-02 A1, AC-01.8); another role → the forbidden page (AC-01.9). */
export function RequireRole({
  roles,
  children,
}: {
  readonly roles: readonly Role[];
  readonly children: ReactNode;
}) {
  const { user } = useSession();
  if (user === undefined) return <Loading />;
  if (user === null) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <ForbiddenScreen />;
  return children;
}

/** A logged-in user opening SCR-02 goes to the role home (SCR-02 row 1). */
export function GuestOnly({ children }: { readonly children: ReactNode }) {
  const { user } = useSession();
  if (user === undefined) return <Loading />;
  if (user !== null) return <Navigate to={homeOf(user)} replace />;
  return children;
}

/** `/` opens the home screen of the role, or the catalog for a Guest. */
export function HomeRedirect() {
  const { user } = useSession();
  if (user === undefined) return <Loading />;
  return <Navigate to={homeOf(user)} replace />;
}
