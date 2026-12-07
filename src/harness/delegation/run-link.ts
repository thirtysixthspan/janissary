// The window a lost remote link gets before its outstanding work is cancelled. The far-side MCP
// endpoint and the run host share this one definition, so one outage has one deadline.
export const REMOTE_RECONNECT_WINDOW_MS = 60_000;

export type RunLinkOptions = Readonly<{
  // Cancels every outstanding run when the window expires, through the ordinary cancellation path.
  expire: () => void;
  // Holds and resumes the caller terminal's queued writes while the link is down.
  pause?: () => void;
  resume?: () => void;
  now?: () => number;
}>;

// The remote caller's link state as the run host observes it. A lost link or a Detach is an
// outage: the runs keep going and the window runs. Reconnecting inside it only clears the
// deadline; expiry cancels the outstanding runs. Admission reads the same state to refuse a new
// launch before any record exists.
export class RunLink {
  private disconnectedAt?: number;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly options: RunLinkOptions) {}

  get disconnected(): boolean { return this.disconnectedAt !== undefined; }

  changed(disconnectedAt: number | undefined): void {
    if (this.disconnectedAt === disconnectedAt) return;
    const previousDrop = this.disconnectedAt;
    this.disconnectedAt = disconnectedAt;
    this.stop();
    const now = this.options.now?.() ?? performance.now();
    if (previousDrop !== undefined && now - previousDrop >= REMOTE_RECONNECT_WINDOW_MS) this.expire();
    if (disconnectedAt === undefined) {
      this.options.resume?.();
      return;
    }
    this.options.pause?.();
    const remaining = REMOTE_RECONNECT_WINDOW_MS - (now - disconnectedAt);
    if (remaining <= 0) { this.expire(); return; }
    this.timer = setTimeout(() => { this.expire(); }, remaining);
    this.timer.unref?.();
  }

  dispose(): void { this.stop(); }

  private expire(): void {
    this.stop();
    this.options.expire();
  }

  private stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
