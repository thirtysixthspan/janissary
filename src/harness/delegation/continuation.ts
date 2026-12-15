import { observeClaudeLimit, type ClaudeLimitObservation } from '../claude-continuation.js';
import { resumeInstant } from '../auto-resume.js';
import type { ScreenCapture } from '../screen.js';
import type { RunRecord } from './run-record.js';
import { pauseForUsageLimit, resumeFromUsageLimit } from './run-pause.js';

// The role-walk gate on a limit observation: asked whether the attempt has committed, and, when
// it has not, told to report the limit to the walker instead of parking the run. Absent for
// explicit records, whose pause and resume behaviour is unchanged.
export type ContinuationLimitReporter = Readonly<{
  committed: () => boolean;
  reportLimit: () => void;
}>;

export type ContinuationDeps = Readonly<{
  record: RunRecord;
  harnessName: string;
  limit?: ContinuationLimitReporter;
  now: () => Date;
  // opencode and codex: the tab's existing resumer and the auto-resume entry it scheduled.
  parked: () => boolean;
  pending: () => Readonly<{ nextRun: number }> | undefined;
  // claude: schedule the one fallback, and cancel it when a native wait supersedes it. The settled
  // callback runs when the entry leaves the schedule, delivered or cancelled.
  schedule: (resumeAt: number, settled: () => void) => void;
  cancel: () => void;
}>;

// A Claude limit notice's identity for re-arm purposes: the reset it states and whether Claude is
// holding the session itself. The clock-derived resume instant is deliberately absent, because it
// moves on every capture once the reset is behind us.
function noticeKey(observation: ClaudeLimitObservation): string {
  if (observation.kind === 'none') return 'none';
  const reset = observation.reset;
  const stated = reset === undefined
    ? 'none'
    : reset.kind === 'in'
      ? `in:${reset.ms}`
      : reset.kind === 'at'
        ? `at:${reset.time.hour}:${reset.time.minute}`
        : `on:${reset.month}:${reset.day}:${reset.time.hour}:${reset.time.minute}`;
  return `${observation.native ? 'native' : 'stop'}:${stated}`;
}

// The per-run usage-limit continuation. Claude's native wait is observed first and owns the
// resumption while it is active; a recognizable non-native stop is covered by at most one
// Janissary resume, and only when the reset is known. For opencode
// and codex the machine mirrors the tab's existing auto-resume entry instead of scheduling.
// Every pause and resume goes through the record's transitions, so the resumed lifecycle event is
// queued by the same transition that returns the status to running.
export class RunContinuation {
  private armedNotice: string | undefined;
  private ownsSchedule = false;
  private superseding = false;
  private active = true;

  constructor(private readonly deps: ContinuationDeps) {}

  observe(capture: ScreenCapture): void {
    if (!this.active) return;
    if (this.deps.record.terminalStatus !== undefined) {
      this.stop();
      return;
    }
    if (this.deps.harnessName === 'claude') this.observeClaude(capture);
    else this.mirrorParked();
  }

  // The scheduled entry left the tab schedule, delivered or cancelled: the pause is over either
  // way, and the transition queues the resumed event.
  settled(): void {
    if (!this.active || this.superseding) return;
    this.ownsSchedule = false;
    this.clear();
  }

  // The run is over or its tab is gone: drop the pending state and withdraw only the entry this
  // machine scheduled itself.
  stop(): void {
    if (!this.active) return;
    this.active = false;
    if (this.ownsSchedule) this.deps.cancel();
    this.ownsSchedule = false;
    delete this.deps.record.continuation;
  }

  // A pre-commit limit on a role attempt is reported to the walker at the observation itself and
  // observing stops, so nothing parks and no resume entry is scheduled for the failed attempt.
  private reportLimitIfUncommitted(): boolean {
    const limit = this.deps.limit;
    if (limit === undefined || limit.committed()) return false;
    limit.reportLimit();
    this.stop();
    return true;
  }

  private observeClaude(capture: ScreenCapture): void {
    const observation = observeClaudeLimit(capture.text);
    if (observation.kind === 'none') {
      this.armedNotice = undefined;
      this.clear();
      return;
    }
    if (this.reportLimitIfUncommitted()) return;
    const resumeAt = observation.reset === undefined ? undefined : resumeInstant(observation.reset, this.deps.now());
    if (observation.native) {
      this.blockNative(resumeAt);
      return;
    }
    this.block(resumeAt);
    // A blockage the app already acted on is not re-armed by the same screen redrawn unchanged,
    // even after its entry fired and the clock moved the instant the reset resolves to.
    const notice = noticeKey(observation);
    if (notice === this.armedNotice) return;
    if (resumeAt === undefined || this.ownsSchedule) return;
    this.armedNotice = notice;
    this.ownsSchedule = true;
    this.deps.record.continuation = { kind: 'scheduled', resumeAt: new Date(resumeAt).toISOString() };
    this.deps.schedule(resumeAt, () => { this.settled(); });
  }

  // A native wait owns the resumption: any fallback already scheduled is withdrawn, and the
  // cancellation it triggers must not read as a delivered resume.
  private blockNative(resumeAt: number | undefined): void {
    if (this.ownsSchedule) {
      this.superseding = true;
      this.deps.cancel();
      this.superseding = false;
      this.ownsSchedule = false;
      this.armedNotice = undefined;
    }
    this.block(resumeAt);
    this.deps.record.continuation = {
      kind: 'native',
      ...(resumeAt !== undefined && { resumeAt: new Date(resumeAt).toISOString() }),
    };
  }

  private mirrorParked(): void {
    const entry = this.deps.pending();
    if (!this.deps.parked() || entry === undefined) {
      this.clear();
      return;
    }
    if (this.reportLimitIfUncommitted()) return;
    this.block(entry.nextRun);
    this.deps.record.continuation = { kind: 'scheduled', resumeAt: new Date(entry.nextRun).toISOString() };
  }

  private block(resumeAt: number | undefined): void {
    const resumeAtIso = resumeAt === undefined ? undefined : new Date(resumeAt).toISOString();
    const record = this.deps.record;
    if (record.status === 'waiting_for_usage_limit' && record.resumeAt === resumeAtIso) return;
    pauseForUsageLimit(record, resumeAtIso, this.deps.now().toISOString());
  }

  // The blockage is over: withdraw the entry this machine scheduled, if it is still pending, and
  // return the record to running. A withdrawal's own settled callback must not resume twice.
  private clear(): void {
    if (this.ownsSchedule) {
      this.superseding = true;
      this.deps.cancel();
      this.superseding = false;
      this.ownsSchedule = false;
    }
    delete this.deps.record.continuation;
    resumeFromUsageLimit(this.deps.record, this.deps.now().toISOString());
  }
}
