import { useEffect, useRef } from 'react';

/**
 * Calls `load` at once and then every `intervalMs` while mounted (ADR-005: 2 s on SCR-04, SCR-08).
 * Calls never overlap and are skipped while the tab is hidden.
 */
export function usePolling(load: () => Promise<unknown>, intervalMs = 2000): void {
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });

  useEffect(() => {
    let running = false;
    let stopped = false;
    const tick = () => {
      if (running || stopped || document.visibilityState === 'hidden') return;
      running = true;
      latest
        .current()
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
  }, [intervalMs]);
}
