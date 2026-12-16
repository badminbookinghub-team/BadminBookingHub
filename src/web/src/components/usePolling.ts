import { useEffect } from 'react';

/**
 * Calls `load` at once and then every `intervalMs` while mounted (ADR-005: 2 s on SCR-04, SCR-08).
 * A new `load` (e.g. another date) restarts polling at once, so pass a memoised callback.
 * Calls never overlap and are skipped while the tab is hidden.
 */
export function usePolling(load: () => Promise<unknown>, intervalMs = 2000): void {
  useEffect(() => {
    let running = false;
    let stopped = false;
    const tick = () => {
      if (running || stopped || document.visibilityState === 'hidden') return;
      running = true;
      load()
        .catch(() => undefined)
        .finally(() => {
          running = false;
        });
    };
    tick();
    const timer = setInterval(tick, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load, intervalMs]);
}
