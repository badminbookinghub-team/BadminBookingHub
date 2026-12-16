import { Route, Routes } from 'react-router';
import { AppLayout } from '../components/AppLayout';
import { CourtsScreen } from '../screens/admin/CourtsScreen';
import { PoliciesScreen } from '../screens/admin/PoliciesScreen';
import { PricesScreen } from '../screens/admin/PricesScreen';
import { UsersScreen } from '../screens/admin/UsersScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { NotFoundScreen } from '../screens/common/NotFoundScreen';
import { AccountScreen } from '../screens/player/AccountScreen';
import { AvailabilityScreen } from '../screens/player/AvailabilityScreen';
import { CatalogScreen } from '../screens/player/CatalogScreen';
import { ConfirmScreen } from '../screens/player/ConfirmScreen';
import { MyBookingsScreen } from '../screens/player/MyBookingsScreen';
import { ScheduleScreen } from '../screens/staff/ScheduleScreen';
import { WalkInScreen } from '../screens/staff/WalkInScreen';
import { GuestOnly, HomeRedirect, RequireRole } from './guards';

const player = ['PLAYER'] as const;
/** The Admin can do every front-desk operation (PA2 §4, PA3 §6.1). */
const frontDesk = ['STAFF', 'ADMIN'] as const;
const admin = ['ADMIN'] as const;

const ADMIN_SCREENS = [
  ['admin/courts', <CourtsScreen key="courts" />],
  ['admin/prices', <PricesScreen key="prices" />],
  ['admin/users', <UsersScreen key="users" />],
  ['admin/policies', <PoliciesScreen key="policies" />],
] as const;

/** Route table (PA3 §6.1). Screens are added here as modules 15 – 17 build them. */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomeRedirect />} />
        <Route
          path="login"
          element={
            <GuestOnly>
              <LoginScreen />
            </GuestOnly>
          }
        />
        <Route
          path="register"
          element={
            <GuestOnly>
              <RegisterScreen />
            </GuestOnly>
          }
        />
        <Route path="courts" element={<CatalogScreen />} />
        <Route path="availability" element={<AvailabilityScreen />} />
        <Route
          path="book"
          element={
            <RequireRole roles={player}>
              <ConfirmScreen />
            </RequireRole>
          }
        />
        <Route
          path="my-bookings"
          element={
            <RequireRole roles={player}>
              <MyBookingsScreen />
            </RequireRole>
          }
        />
        <Route
          path="account"
          element={
            <RequireRole roles={player}>
              <AccountScreen />
            </RequireRole>
          }
        />
        <Route
          path="front-desk"
          element={
            <RequireRole roles={frontDesk}>
              <ScheduleScreen />
            </RequireRole>
          }
        />
        <Route
          path="front-desk/walk-in"
          element={
            <RequireRole roles={frontDesk}>
              <WalkInScreen />
            </RequireRole>
          }
        />
        {ADMIN_SCREENS.map(([path, screen]) => (
          <Route
            key={path}
            path={path}
            element={<RequireRole roles={admin}>{screen}</RequireRole>}
          />
        ))}
        <Route path="*" element={<NotFoundScreen />} />
      </Route>
    </Routes>
  );
}
