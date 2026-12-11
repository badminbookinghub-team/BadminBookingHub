import { Route, Routes } from 'react-router';
import { AppLayout } from '../components/AppLayout';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { NotFoundScreen } from '../screens/common/NotFoundScreen';
import { GuestOnly, HomeRedirect } from './guards';

/** Route table (PA3 §6.1). Screens are added here by modules 15 – 17 as they are built. */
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
        <Route path="*" element={<NotFoundScreen />} />
      </Route>
    </Routes>
  );
}
