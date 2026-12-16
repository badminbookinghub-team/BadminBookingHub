/** Spec 17 S17-1 … S17-8: Admin screens against a scripted API. */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi as vitest } from 'vitest';
import { AppRoutes } from '../src/app/AppRoutes';
import { vi } from '../src/i18n/vi';
import { asUser, mockFetch, renderAt } from './support';

afterEach(() => {
  vitest.unstubAllGlobals();
});

const a = vi.admin;
const dialog = () => screen.getByRole('dialog');

describe('SCR-13 Booking Policies (UC-23)', () => {
  it('S17-7 hours on screen, minutes on the API; old/new comparison (AC-06.10)', async () => {
    const { calls } = mockFetch({
      'GET /auth/me': asUser('ADMIN'),
      'GET /admin/settings': {
        status: 200,
        body: {
          settings: {
            advanceWindowDays: 14,
            quotaMinutes: 600,
            cancellationDeadlineMinutes: 360,
            updatedAt: 'x',
          },
        },
      },
      'PUT /admin/settings': {
        status: 200,
        body: {
          settings: {
            advanceWindowDays: 7,
            quotaMinutes: 480,
            cancellationDeadlineMinutes: 720,
            updatedAt: 'y',
          },
        },
      },
    });
    renderAt('/admin/policies', <AppRoutes />);
    const user = userEvent.setup();
    const quota = await screen.findByLabelText(a.policies.quota);
    expect(quota).toHaveValue('10');
    const set = async (label: string, value: string) => {
      const f = screen.getByLabelText(label);
      await user.clear(f);
      if (value !== '') await user.type(f, value);
    };
    await set(a.policies.advance, '');
    await user.click(screen.getByRole('button', { name: a.save }));
    expect(screen.getByLabelText(a.policies.advance)).toHaveAccessibleDescription(a.numberRequired);
    await set(a.policies.advance, '7');
    await set(a.policies.quota, '8');
    await set(a.policies.deadline, '12');
    await user.click(screen.getByRole('button', { name: a.save }));
    const rows = within(dialog()).getAllByRole('row');
    expect(rows[1]).toHaveTextContent(`${a.policies.advance}147`);
    expect(rows[2]).toHaveTextContent(`${a.policies.quota}108`);
    await user.click(within(dialog()).getByRole('button', { name: a.confirm }));
    expect(await screen.findByText(a.policies.saved)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
      advanceWindowDays: 7,
      quotaMinutes: 480,
      cancellationDeadlineMinutes: 720,
    });
  });
});
