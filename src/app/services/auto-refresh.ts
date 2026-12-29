const REFRESH_INTERVAL_MS = 60_000;
// After this long without interaction polling stops, so the backend can sleep.
const IDLE_LIMIT_MS = 5 * 60_000;
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const;

export class AutoRefresh {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private lastActivity = 0;
  private lastRefresh = 0;

  constructor(private readonly refresh: () => Promise<unknown>) {}

  start(): void {
    if (this.intervalId) {
      return;
    }
    this.lastActivity = this.lastRefresh = Date.now();
    this.intervalId = setInterval(() => this.tick(), REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', this.onActivity);
    for (const event of ACTIVITY_EVENTS) {
      document.addEventListener(event, this.onActivity, { passive: true });
    }
  }

  stop(): void {
    if (!this.intervalId) {
      return;
    }
    clearInterval(this.intervalId);
    this.intervalId = null;
    document.removeEventListener('visibilitychange', this.onActivity);
    for (const event of ACTIVITY_EVENTS) {
      document.removeEventListener(event, this.onActivity);
    }
  }

  private readonly onActivity = (): void => {
    if (document.hidden) {
      return;
    }
    this.lastActivity = Date.now();
    if (this.lastActivity - this.lastRefresh >= REFRESH_INTERVAL_MS) {
      this.tick();
    }
  };

  private tick(): void {
    const now = Date.now();
    if (document.hidden || now - this.lastActivity > IDLE_LIMIT_MS) {
      return;
    }
    this.lastRefresh = now;
    this.refresh().catch(() => undefined);
  }
}
