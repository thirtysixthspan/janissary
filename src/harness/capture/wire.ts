import { buildAutoApprover } from '../auto-approve-wire.js';
import { buildAutoResumer } from '../auto-resume-wire.js';
import { busyStatusHandler } from '../busy-status.js';
import { detectCapture } from './detect.js';
import type { HarnessAutoApprover } from '../auto-approve.js';
import type { HarnessAutoResumer } from '../auto-resume.js';
import type { ScreenCapture } from '../screen.js';
import type { Managers } from '../../managers.js';

// Which consumers a harness tab's screen reader feeds, and in what order. Split out of
// `HarnessManager` for the same reason `auto-approve-wire.ts` was: the manager decides *that* a tab
// gets a reader, not what hangs off it.
export type CaptureWiring = {
  handler: ((capture: ScreenCapture) => void) | undefined;
  autoApprover: HarnessAutoApprover | undefined;
  autoResumer: HarnessAutoResumer | undefined;
};

// Build the screen-reader callback that feeds each fresh capture to whichever consumers apply: the
// auto-approver (when `autoApprove` is on), the auto-resumer (when `autoResume` is on), and the
// busy/ready status handler (when the harness has a detector). `detectCapture` feeds the first two
// and decides what the capture means — the same step the far side's remote detection runs — and the
// busy handler then reports that decision onto the tab. Returns an undefined handler when none
// applies, so the reader runs exactly as it would with no consumers.
export function captureWiring(
  managers: Managers, name: string, label: string, id: string, autoApprove: boolean, autoResume: boolean,
): CaptureWiring {
  const approver = autoApprove ? buildAutoApprover(managers, name, label, id) : undefined;
  const resumer = autoResume ? buildAutoResumer(managers, name, label) : undefined;
  const busyHandler = busyStatusHandler(name, label, managers, id);
  if (!approver && !resumer && !busyHandler) return { handler: undefined, autoApprover: undefined, autoResumer: undefined };
  return {
    autoApprover: approver,
    autoResumer: resumer,
    handler: (capture) => {
      const observation = detectCapture(capture, name, approver, resumer);
      busyHandler?.(capture, observation);
    },
  };
}
