import { detectPermissionGate, type HarnessAutoApprover } from '../auto-approve.js';
import { observeResumeLimit, type HarnessAutoResumer } from '../auto-resume.js';
import { observeClaudeLimit } from '../claude-continuation.js';
import type { ScreenCapture } from '../screen.js';

// What one capture means for a harness's busy, gate, and parked state, resolved once so the local tab
// wiring and the far side's remote detection read it identically. `gate` is whether a permission prompt
// is on screen, `stuck` whether nothing is going to answer it (no approver, or one that stood down), and
// `parked` whether the resumer has scheduled a resume for a usage limit. `usageLimit` is that same
// limit fact whether or not a resumer exists: the resumer's `parked`, or the harness's own limit
// recognizer answering on the capture text.
export type CaptureObservation = { gate: boolean; stuck: boolean; parked: boolean; usageLimit: boolean };

// Feed one capture to the approver and then the resumer, and report what it means. The approver runs
// first so `stuck` reads its state as of this same capture, and the resumer before `parked` is read for
// the same reason. A settled capture (the reader's confirming re-read of an unchanged screen) reaches
// neither: the approver reads an identical repeat of a gate it answered as a gate it could not clear, and
// the resumer a blockage it has already acted on. Its gate is read from the screen instead, as it is for
// a harness with no approver at all.
export function detectCapture(
  capture: ScreenCapture, harnessName: string,
  approver: HarnessAutoApprover | undefined, resumer: HarnessAutoResumer | undefined,
): CaptureObservation {
  let gate: boolean | undefined;
  if (!capture.settled) {
    gate = approver?.onCapture(capture);
    resumer?.onCapture(capture);
  }
  const parked = resumer?.isParked ?? false;
  // Dispatched on the harness name because the claude pattern would also match codex's banner wording.
  // Unlike the approver and resumer feeds above, the recognizers are pure reads of the capture text, so
  // they run on settled captures too.
  const recognized = harnessName === 'claude'
    ? observeClaudeLimit(capture.text).kind === 'limit'
    : observeResumeLimit(capture.text, harnessName) !== undefined;
  return {
    gate: gate ?? detectPermissionGate(capture.text, harnessName),
    stuck: !approver || approver.isStuck,
    parked,
    usageLimit: parked || recognized,
  };
}
