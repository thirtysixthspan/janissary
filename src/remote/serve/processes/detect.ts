import { HarnessScreenReader, type ScreenCapture } from '../../../harness/screen.js';
import { HarnessAutoApprover } from '../../../harness/auto/approve.js';
import { HarnessAutoResumer, RESUME_ENTRY_ID } from '../../../harness/auto/resume.js';
import { BusyTracker, type BusyTransition } from '../../../harness/busy/status.js';
import { BUSY_TABLE, classifyBusy } from '../../../harness/busy/classify.js';
import { detectCapture } from '../../../harness/capture/detect.js';
import type { HarnessPty } from '../../../harness/input.js';
import { createKeepAlive, type KeepAliveHandle } from '../../../harness/keep/alive/index.js';
import type { KeepAliveSetting, KeepAliveState } from '../../../harness/keep/alive/setting.js';
import type { ServerFrame } from '../../protocol-frames.js';

export type HarnessDetection = {
  latestCapture: () => ScreenCapture | undefined;
  snapshot: () => BusyTransition;
  currentBusy: () => boolean;
  recheck: (delivered: boolean) => void;
  delivered: () => void;
  dispose: () => void;
  // An additional capture consumer for an observer with a later lifecycle edge than the spawn
  // (the delegated run's continuation), and whether the limit resumer is parked on a resume.
  observe: (observer: (capture: ScreenCapture) => void) => () => void;
  parked: () => boolean;
  keepAliveState: () => KeepAliveState | undefined;
};

// Where a delegated child's resume goes when the run host owns the run: the far-side continuation
// schedules and writes it here instead of reporting it to the client. The resumer still owns
// OpenCode and Codex detection; only its four callbacks are redirected.
export type ResumeHandlers = Readonly<{
  schedule: (resumeAt: number) => string;
  cancel: () => void;
  scheduled: (resumeAt: number) => void;
  settled: () => void;
}>;

/**
 * The far-side counterpart of `captureWiring()`/`buildAutoApprover()`: gate-detection, approval
 * keystroke injection, busy/ready classification, and limit-screen detection for one remote harness
 * spawn, reporting through `send` (a `ServerFrame`) instead of `notify()`/`managers.tab`, since
 * there is no local tab state on this side of the wire. Built unconditionally for every harness
 * spawn (busy/ready tracking applies whether or not auto-approve is on, exactly as `captureWiring()`
 * builds it); the approver only when `autoApprove` is true.
 *
 * The screen reader is fed via `messageBus.emit('pty', …)` — `RemoteProcesses` must emit those
 * alongside `output`/`exit` for this to ever see a byte (see the version-18 entry in the
 * protocol-versions section of `product/specs/remote-server.md`), the same way
 * `PseudoterminalManager.spawn` feeds a local one.
 *
 * Auto-resume is split rather than mirrored: the resumer here only *reports* a limit, because the
 * resume is scheduled and delivered by the client — which owns the clock the reset is stated in, and
 * the schedule the entry belongs to. The client answers with `resume-ack` when that entry has left
 * its schedule, which is what `delivered()` answers. A limit screen that clears before its reset is
 * sent as `resume-cancel`, so the client withdraws the entry the way a local resumer's `cancel` does.
 * A delegated child is the exception: its run host owns the run, so supplied `resume` handlers keep
 * the same detection but schedule, cancel, and settle the resume on this host instead.
 */
export function buildHarnessDetection(
  id: string, harnessName: string, cols: number, rows: number, autoApprove: boolean, autoResume: boolean,
  pty: HarnessPty, hasQuestion: () => boolean, keepAliveSetting: KeepAliveSetting | undefined,
  send: (frame: ServerFrame) => void, isOutstanding: () => boolean, resume?: ResumeHandlers,
): HarnessDetection {
  const tracker = Object.hasOwn(BUSY_TABLE, harnessName) ? new BusyTracker() : undefined;
  let approver: HarnessAutoApprover | undefined;
  if (autoApprove) {
    approver = new HarnessAutoApprover({
      harnessName,
      approve: (keystroke) => { pty.input(id, keystroke); },
      notify: (message, capture) => send({
        type: 'gate-event', id, message, capturedAt: capture.capturedAt, capture: capture.text,
      }),
    });
  }
  // Only a limit whose clause the client can act on is reported: `HarnessAutoResumer` recognizes the
  // screen and the clause together, so a limit stating no usable reset never produces a frame.
  const resumer = autoResume
    ? new HarnessAutoResumer({
      harnessName,
      schedule: resume?.schedule ?? (() => RESUME_ENTRY_ID),
      cancel: resume?.cancel ?? (() => send({ type: 'resume-cancel', id })),
      onScheduled: resume === undefined
        ? (reset, _resumeAt, capture) => send({
          type: 'resume-event', id, reset, capturedAt: capture.capturedAt, capture: capture.text,
        })
        : (_reset, resumeAt) => { resume.scheduled(resumeAt); },
      onSettled: resume === undefined ? () => {} : () => { resume.settled(); },
    })
    : undefined;
  const report = (transition: BusyTransition | undefined): void => {
    if (transition) send({ type: 'busy-transition', id, ...transition });
  };
  const keepAliveHandle: KeepAliveHandle | undefined = keepAliveSetting === undefined ? undefined : createKeepAlive({
    setting: keepAliveSetting,
    harnessName,
    ptyId: id,
    pty,
    hasQuestion,
    onState: (state) => { send({ type: 'keep-alive-state', id, state }); },
  });
  // The same detection step `captureWiring()` runs locally decides what each capture means; only the
  // reporting differs, as a frame here instead of a tab write.
  const reader = new HarnessScreenReader(id, cols, rows, (capture) => {
    const observation = detectCapture(capture, harnessName, approver, resumer);
    keepAliveHandle?.onCapture({
      gate: observation.gate, parked: observation.parked, usageLimit: observation.usageLimit,
    });
    if (tracker !== undefined) {
      if (keepAliveHandle !== undefined && !observation.parked && !observation.gate
        && classifyBusy(capture, harnessName) === 'busy') keepAliveHandle.onCommittedBusy(true);
      const keepAliveTurn = keepAliveHandle?.isKeepAliveTurn();
      report(tracker.observe(capture, harnessName, {
        ...observation, delegating: isOutstanding(), hasUnread: 'remote',
        ...(keepAliveTurn !== undefined && { keepAliveTurn }),
      }));
      keepAliveHandle?.onCommittedBusy(tracker.current());
    }
  });
  return {
    latestCapture: () => reader.latestCapture(),
    snapshot: () => tracker?.snapshot() ?? { busy: true, unread: false },
    currentBusy: () => tracker?.current() ?? true,
    recheck: (delivered) => report(tracker?.recheck(isOutstanding(), delivered)),
    delivered: () => resumer?.onSettled(),
    dispose: () => { keepAliveHandle?.dispose(); reader.dispose(); },
    observe: (observer) => reader.observe(observer),
    parked: () => resumer?.isParked ?? false,
    keepAliveState: () => keepAliveHandle?.state(),
  };
}
