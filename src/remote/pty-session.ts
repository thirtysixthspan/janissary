import { messageBus } from '../bus.js';
import { notify } from '../notifications/index.js';
import { writeCaptureFile } from '../harness/capture/file.js';
import { applyBusyTransition } from '../harness/busy/status.js';
import { reportKeepAliveState } from '../harness/keep/alive/state.js';
import { reportAutoApproved } from '../harness/auto/approved.js';
import { AUTO_APPROVED_MESSAGE } from '../harness/auto/approve.js';
import { reportAutoResumeScheduled, reportAutoResumed } from '../harness/auto/resume-state.js';
import { RESUME_ENTRY_ID, resumeEntry, resumeInstant } from '../harness/auto/resume.js';
import { optionalModelAndEffort } from '../harness/identity-env.js';
import { fmtNextRun } from '../schedule/display.js';
import type { PtyLaunch, PtySession } from '../pty.js';
import type { Managers } from '../managers.js';
import type { RemoteChannel } from './channel/index.js';
import type { KeepAliveSetting } from '../harness/keep/alive/setting.js';

// The decisions a remote process is started with, mirroring `spawnPty`'s own arguments. `program`
// is the *remote binary's* name (`claude`, not `ssh`), so the connections panel reports a
// local-looking `terminal:claude` row for a remote harness tab.
export type RemotePtyOptions = {
  id: string;
  program: string;
  command: string;
  harness?: string;
  // The model and effort the harness was launched with, when given. The far side publishes them in
  // the harness's own environment, as it does every other harness variable.
  model?: string;
  effort?: string;
  cwd?: string;
  shell?: { nonce: string };
  launch?: PtyLaunch;
  env?: Record<string, string>;
  offline?: boolean;
  // `-b`: the remote starts its own e2e browser for this process. A fact the remote acts on, not a
  // value computed here — the endpoint it produces names ports on that host.
  browser?: boolean;
  cols: number;
  rows: number;
  agentName?: string;
  // Whether the far side should auto-approve this harness's own permission gates. Meaningful only
  // alongside `harness`; ignored by the far side for anything else, same as `harness` itself.
  autoApprove?: boolean;
  // Whether the far side should recognize a subscription-limit screen on this harness and report it.
  // Same shape as autoApprove: a fact the far side acts on, meaningful only alongside `harness`.
  autoResume?: boolean;
  // The harness's keep-alive setting, when launched with one. Meaningful only alongside
  // `harness`, like `autoApprove`; sent on the spawn frame for the far side to act on.
  keepAlive?: KeepAliveSetting;
  mcp?: boolean;
  // The harness's own scoped credential, minted on this side and registered again on an adopt.
  mcpScope?: string;
  memory?: boolean;
};

/**
 * A process running on another machine, surfaced locally as an object satisfying `PtySession`
 * (`src/pty.ts`). `write`, `resize`, and `kill` send input/resize/kill frames; inbound output frames
 * are published on the message bus under the session's id — byte-for-byte what
 * `PseudoterminalManager.spawn` does for a local PTY. Everything already built on a PTY id (the
 * screen reader, the asciicast recorder, busy-status detection, auto-approve, `send`, `schedule`,
 * monitoring, the connections panel) therefore works without knowing where the process runs.
 */
export function createRemotePtySession(
  channel: RemoteChannel,
  managers: Managers,
  options: RemotePtyOptions,
  onExit: (exitCode: number) => void,
): PtySession {
  const { id, program, command, harness, model, effort, cwd, shell, launch, env, offline, browser, cols, rows, agentName, autoApprove, autoResume, keepAlive, mcp, mcpScope, memory } = options;
  let attaching = true;
  const pending: Array<() => void> = [];
  const deliver = (callback: () => void) => {
    if (attaching) pending.push(callback);
    else callback();
  };
  channel.attach(id, {
    onOutput: (data) => deliver(() => messageBus.emit('pty', { type: 'data', id, data })),
    onExit: (exitCode) => deliver(() => onExit(exitCode)),
    // Only ever fires for a harness spawn — the far side never emits either frame for anything else
    // (see the version-18 entry in the protocol-versions section of
    // `product/specs/remote-server.md`) — so `agentName` (the
    // owning tab's label, always set for a harness spawn by `registerRemotePty`) is always present
    // here. Translates the far side's report into exactly what a local detector would have produced:
    // a capture file, a `notify()` call, and the same busy-dot/unread calls `busyStatusHandler`
    // makes. A live report (`replayed` false) is stamped with no detection time so it toasts like a
    // local one would; a report replayed after a reattach is stamped with the original detection
    // time (not now) so it is dated in the feed and never toasted. The far-side approver attaches a
    // capture to an approval and to a stand-down alike, so only the approval's message lights the
    // tab's auto-approve flag. A capture can still be absent, from a remote that predates stand-down
    // captures.
    onGateEvent: (message, capturedAt, replayed, capture) => deliver(() => {
      const label = agentName ?? '';
      const openFile = capture === undefined ? undefined : writeCaptureFile(label, capturedAt, capture);
      notify(managers, 'auto-approve', label, message, {
        openFile,
        detectedAt: replayed ? new Date(capturedAt) : undefined,
      });
      if (message === AUTO_APPROVED_MESSAGE) reportAutoApproved(managers, label);
    }),
    onBusyTransition: (busy, unread, unreadIfClear, keepUnread) => deliver(() => {
      const label = agentName ?? '';
      applyBusyTransition(managers, label, {
        busy, unread, ...(unreadIfClear && { unreadIfClear }), ...(keepUnread && { keepUnread }),
      });
      messageBus.emit('state', { type: 'dirty' });
    }),
    onKeepAliveState: (state) => deliver(() => {
      const label = agentName ?? '';
      reportKeepAliveState(managers, label, state);
    }),
    // A recognized limit, which the far side reports but cannot act on: the resume belongs to this
    // side's scheduler and clock, so the entry is appended here exactly as a local detector would
    // append it, and the far side is told when the entry has left the schedule — delivered or
    // cancelled — so its detector re-arms. A report replayed after a reattach carries the original
    // detection time, and its reset is usually long past, which `resumeInstant` reads as "resume at
    // once": the tab rejoins on reattach rather than waiting out a limit that has already reset.
    onResumeEvent: (reset, capturedAt, replayed, capture) => deliver(() => {
      const label = agentName ?? '';
      const resumeAt = resumeInstant(reset, new Date());
      const openFile = capture === undefined ? undefined : writeCaptureFile(label, capturedAt, capture);
      notify(managers, 'auto-resume', label, `Hit a usage limit; resuming at ${fmtNextRun(resumeAt)}`, {
        openFile,
        detectedAt: replayed ? new Date(capturedAt) : undefined,
      });
      const settleResume = () => {
        channel.send({ type: 'resume-ack', id });
        reportAutoResumed(managers, label);
      };
      managers.schedule.add(label, resumeEntry(resumeAt), { fired: settleResume, removed: settleResume });
      reportAutoResumeScheduled(managers, label);
    }),
    // The limit cleared before its reset. Withdrawing the entry runs its `removed` hook above, which
    // acknowledges the far side and puts the strip flag back, exactly as a user's own cancel does.
    onResumeCancel: () => deliver(() => {
      managers.schedule.cancel(agentName ?? '', RESUME_ENTRY_ID);
    }),
  });
  if (pending.length === 0) attaching = false;
  else queueMicrotask(() => {
    attaching = false;
    for (const callback of pending) callback();
    pending.length = 0;
  });
  channel.send({
    type: 'spawn', id, program, command, mode: 'pty', harness, cwd, shell, launch, env, cols, rows, offline, browser, autoApprove, autoResume, mcp, mcpScope,
    ...optionalModelAndEffort(model, effort),
    ...(memory === true && { memory }),
    ...(keepAlive !== undefined && { keepAlive }),
    ...(agentName && { agentName }),
  });
  return {
    id,
    program,
    write: (data) => channel.send({ type: 'input', id, data }),
    resize: (c, r) => channel.send({ type: 'resize', id, cols: Math.max(1, c), rows: Math.max(1, r) }),
    kill: () => channel.send({ type: 'kill', id }),
  };
}
