import { Route, Routes } from 'react-router';
import { AppLayout } from '../components/AppLayout';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { NotFoundScreen } from '../screens/common/NotFoundScreen';
import { AccountScreen } from '../screens/player/AccountScreen';
import { GuestOnly, HomeRedirect, RequireRole } from './guards';

const player = ['PLAYER'] as const;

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
        <Route
          path="account"
          element={
            <RequireRole roles={player}>
              <AccountScreen />
            </RequireRole>
          }
        />
        <Route path="*" element={<NotFoundScreen />} />
      </Route>
    </Routes>
  );
}
