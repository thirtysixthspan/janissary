import { buildAutoApprover } from '../auto/approve-wire.js';
import { buildAutoResumer } from '../auto/resume-wire.js';
import { busyStatusHandler } from '../busy/status.js';
import { createKeepAlive, type KeepAliveHandle } from '../keep/alive/index.js';
import { reportKeepAliveState } from '../keep/alive/state.js';
import type { KeepAliveSetting } from '../keep/alive/setting.js';
import { detectCapture } from './detect.js';
import type { HarnessAutoApprover } from '../auto/approve.js';
import type { HarnessAutoResumer } from '../auto/resume.js';
import type { ScreenCapture } from '../screen.js';
import type { Managers } from '../../managers.js';

// Which consumers a harness tab's screen reader feeds, and in what order. Split out of
// `HarnessManager` for the same reason `auto-approve-wire.ts` was: the manager decides *that* a tab
// gets a reader, not what hangs off it.
export type CaptureWiring = {
  handler: ((capture: ScreenCapture) => void) | undefined;
  autoApprover: HarnessAutoApprover | undefined;
  autoResumer: HarnessAutoResumer | undefined;
  keepAlive: KeepAliveHandle | undefined;
};

// Build the screen-reader callback that feeds each fresh capture to whichever consumers apply: the
// auto-approver (when `autoApprove` is on), the auto-resumer (when `autoResume` is on), the keep-alive
// module (when a setting is given), and the busy/ready status handler (when the harness has a
// detector). `detectCapture` feeds the first two and decides what the capture means — the same step
// the far side's remote detection runs — the module then receives that resolved observation's gate,
// parked, and usage-limit facts, and the busy handler reports the decision onto the tab. Returns an
// undefined handler when none applies, so the reader runs exactly as it would with no consumers.
export function captureWiring(
  managers: Managers, name: string, label: string, id: string, autoApprove: boolean, autoResume: boolean,
  keepAlive?: KeepAliveSetting,
): CaptureWiring {
  const approver = autoApprove ? buildAutoApprover(managers, name, label, id) : undefined;
  const resumer = autoResume ? buildAutoResumer(managers, name, label) : undefined;
  const keepAliveHandle = keepAlive ? createKeepAlive({
    setting: keepAlive,
    harnessName: name,
    ptyId: id,
    pty: managers.pty,
    hasQuestion: () => managers.questions.pendingFor(label) !== undefined,
    onState: (state) => { reportKeepAliveState(managers, label, state); },
  }) : undefined;
  const busyHandler = busyStatusHandler(name, label, managers, id, keepAliveHandle);
  if (!approver && !resumer && !busyHandler && !keepAliveHandle) {
    return { handler: undefined, autoApprover: undefined, autoResumer: undefined, keepAlive: undefined };
  }
  return {
    autoApprover: approver,
    autoResumer: resumer,
    keepAlive: keepAliveHandle,
    handler: (capture) => {
      const observation = detectCapture(capture, name, approver, resumer);
      keepAliveHandle?.onCapture({
        gate: observation.gate, parked: observation.parked, usageLimit: observation.usageLimit,
      });
      busyHandler?.(capture, observation);
    },
  };
}
