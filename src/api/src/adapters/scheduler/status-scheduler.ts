/** One periodic maintenance task, e.g. BookingMaintenanceService.completeDue. */
export type MaintenanceTask = () => Promise<unknown>;

/**
 * Runs the time-driven booking changes inside the API process (PA3 StatusScheduler, G10): one tick
 * at start to catch up, then one per interval. Ticks never overlap; a failed tick is logged and
 * the next one runs as usual.
 */
export class StatusScheduler {
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;

  constructor(
    private readonly tasks: readonly MaintenanceTask[],
    private readonly intervalMs: number,
    private readonly logError: (error: unknown) => void,
  ) {}

  start(): void {
    if (this.timer !== null) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
    void this.tick();
  }

  /** Runs every task once unless a tick is already running. */
  tick(): Promise<void> {
    if (this.running !== null) return this.running;
    this.running = (async () => {
      for (const task of this.tasks) {
        try {
          await task();
        } catch (error) {
          this.logError(error);
        }
      }
    })().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  async stop(): Promise<void> {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    await this.running;
  }
}
