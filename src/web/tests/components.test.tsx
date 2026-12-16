/** Spec 14 S14-6 and S14-8: shared components and polling. */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi as vitest } from 'vitest';
import { Banner } from '../src/components/Banner';
import { Dialog } from '../src/components/Dialog';
import { CheckboxField, focusFirstInvalid, TextField } from '../src/components/fields';
import { StatusBadge } from '../src/components/StatusBadge';
import { usePolling } from '../src/components/usePolling';
import { vi } from '../src/i18n/vi';

afterEach(() => {
  vitest.useRealTimers();
});

describe('fields (NFR-09, PA3 §6.3 row 3)', () => {
  it('links the error to the field and focuses the first invalid one', () => {
    function Form() {
      const ref = useRef<HTMLFormElement>(null);
      return (
        <form ref={ref}>
          <TextField label="Họ và tên" />
          <TextField
            label="Số điện thoại"
            error="Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0"
          />
          <CheckboxField label="Tôi đồng ý" error="Bạn cần đồng ý" />
          <button
            type="button"
            onClick={() => {
              focusFirstInvalid(ref.current);
            }}
          >
            go
          </button>
        </form>
      );
    }
    render(<Form />);
    const name = screen.getByLabelText('Họ và tên');
    expect(name).not.toHaveAttribute('aria-invalid');
    const phone = screen.getByLabelText('Số điện thoại');
    expect(phone).toHaveAttribute('aria-invalid', 'true');
    expect(phone).toHaveAccessibleDescription('Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0');
    expect(screen.getByLabelText('Tôi đồng ý')).toHaveAccessibleDescription('Bạn cần đồng ý');
    screen.getByRole('button', { name: 'go' }).click();
    expect(phone).toHaveFocus();
  });
});

describe('Banner and StatusBadge (PA3 §6.3 row 1)', () => {
  it('banner is an alert with a title; badges are text', () => {
    render(
      <>
        <Banner kind="warning" title="Chú ý">
          chi tiết
        </Banner>
        <StatusBadge status="NO_SHOW" />
        <StatusBadge status="CHECKED_IN" />
      </>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Cảnh báo: Chú ýchi tiết');
    expect(screen.getByText(vi.status.NO_SHOW)).toBeInTheDocument();
    expect(screen.getByText('Đã check-in')).toBeInTheDocument();
  });
});

describe('Dialog (PA3 §6.3 row 2)', () => {
  it('focuses the safe button, closes on Esc and returns focus to the opener', async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setOpen(true);
            }}
          >
            Hủy đặt sân
          </button>
          <Dialog
            title="Xác nhận hủy"
            open={open}
            onClose={() => {
              setOpen(false);
            }}
          >
            <button type="button" data-autofocus>
              {vi.dialog.back}
            </button>
          </Dialog>
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Hủy đặt sân' });
    await userEvent.click(opener);
    expect(screen.getByRole('heading', { name: 'Xác nhận hủy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: vi.dialog.back })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('heading', { name: 'Xác nhận hủy' })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

describe('usePolling (ADR-005)', () => {
  function Poller({ load }: { readonly load: () => Promise<unknown> }) {
    usePolling(load, 2000);
    return null;
  }

  it('restarts at once when the load function changes (e.g. another date)', async () => {
    vitest.useFakeTimers();
    const first = vitest.fn(() => Promise.resolve());
    const second = vitest.fn(() => Promise.resolve());
    const { rerender } = render(<Poller load={first} />);
    expect(first).toHaveBeenCalledTimes(1);
    rerender(<Poller load={second} />);
    await act(async () => {
      await vitest.advanceTimersByTimeAsync(0);
    });
    expect(second).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vitest.advanceTimersByTimeAsync(2000);
    });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
  });

  it('calls at once and every 2 s, never overlapping, and stops on unmount', async () => {
    vitest.useFakeTimers();
    let release: () => void = () => undefined;
    const load = vitest.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const { unmount } = render(<Poller load={load} />);
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vitest.advanceTimersByTimeAsync(4000);
    });
    expect(load).toHaveBeenCalledTimes(1); // still running: skipped
    await act(async () => {
      release();
      await vitest.advanceTimersByTimeAsync(2000);
    });
    expect(load).toHaveBeenCalledTimes(2);
    unmount();
    await act(async () => {
      release();
      await vitest.advanceTimersByTimeAsync(10_000);
    });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('pauses while the tab is hidden', async () => {
    vitest.useFakeTimers();
    const load = vitest.fn(() => Promise.resolve());
    const visibility = vitest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    render(<Poller load={load} />);
    await act(async () => {
      await vitest.advanceTimersByTimeAsync(6000);
    });
    expect(load).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vitest.advanceTimersByTimeAsync(0);
    });
    expect(load).toHaveBeenCalledTimes(1);
    visibility.mockRestore();
  });
});
