import type { ScreenCapture } from './screen.js';
import { HARNESS_NAMES } from './index.js';
import { detectClaudePermissionGate } from './claude-permission-gate.js';
import { detectCodexPermissionGate, CODEX_APPROVAL_KEYSTROKE } from './codex-permission-gate.js';
import { detectOpencodePermissionGate, OPENCODE_APPROVAL_KEYSTROKE } from './opencode-permission-gate.js';

type GateEntry = {
  detect: (text: string) => boolean;
  keystroke: string;
  isGateLine: (line: string) => boolean;
};

// Per-harness gate detectors + approval keystrokes, one per bundled harness. Every keystroke is
// Enter (`\r`), which accepts the highlighted default option — `y` does not work because these are
// selected-row menus, not y/n prompts. Membership here is also the source of truth for which
// harnesses accept `-y`/auto-approve (see supportsHarnessAutoApprove).
const GATE_TABLE: Record<string, GateEntry> = {
  claude: {
    detect: detectClaudePermissionGate,
    keystroke: '\r',
    isGateLine: (line) => {
      const trimmed = line.trim();
      return isNumberedOptionLine(trimmed) || trimmed.endsWith('?') || trimmed.includes('Esc to cancel');
    },
  },
  codex: {
    detect: detectCodexPermissionGate,
    keystroke: CODEX_APPROVAL_KEYSTROKE,
    isGateLine: (line) => {
      const trimmed = line.trim();
      return trimmed.endsWith('?') || trimmed.endsWith(' needs your approval.')
        || isNumberedOptionLine(trimmed)
        || (trimmed.includes('to confirm') && trimmed.includes('to cancel'));
    },
  },
  opencode: {
    detect: detectOpencodePermissionGate,
    keystroke: OPENCODE_APPROVAL_KEYSTROKE,
    isGateLine: (line) => line.includes('┃'),
  },
};

// Whether `harnessName` has an installed permission-gate detector and therefore supports
// auto-approve (`-y`). Command parsing derives its accepted set from this predicate, so validation
// cannot drift from the detectors that actually exist.
export function supportsHarnessAutoApprove(harnessName: string): boolean {
  return GATE_TABLE[harnessName] !== undefined;
}

// Every harness that supports auto-approve, in catalog order — delivered to the launch dialog so it
// offers the checkbox for exactly the harnesses the command parser accepts `-y` for.
export function autoApproveHarnessNames(): string[] {
  return HARNESS_NAMES.filter((name) => supportsHarnessAutoApprove(name));
}

// The auto-approve harnesses as prose ("claude, opencode, and codex"), for the refusals that name them.
export function describeAutoApproveHarnesses(): string {
  return new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(autoApproveHarnessNames());
}

// Whether the rendered screen `text` is a recognized permission gate for `harnessName`. Pure and
// deterministic; any harness without a table entry returns false.
export function detectPermissionGate(text: string, harnessName: string): boolean {
  const entry = GATE_TABLE[harnessName];
  return entry ? entry.detect(text) : false;
}

// A numbered option row (`1. Yes`, `2. No`, `2.Yes`, or the highlighted `❯ 1. Yes` / `› 1.`), as
// used by the claude and codex menus. The marker is kept out of the comparison, so a highlighted
// option and an unhighlighted one still compare as the same row.
function isNumberedOptionLine(trimmed: string): boolean {
  const withoutMarker = trimmed.startsWith('❯') || trimmed.startsWith('›')
    ? trimmed.slice(1).trimStart()
    : trimmed;
  return /^\d+\./u.test(withoutMarker);
}

// The stable repeat key for a detected gate: only its own lines, in order. Unrelated redraws around
// the gate leave it unchanged, while a different gate still produces a different key.
function gateRepeatKey(text: string, entry: GateEntry): string {
  return text.split('\n').filter((line) => entry.isGateLine(line)).join('\n');
}

// A one-line security warning reported when a harness tab launches auto-approving (`-y`) but
// without a workspace: with no disposable clone (and, on macOS, no sandbox) confining it, an
// auto-approved prompt acts on the user's real working directory unattended. Undefined when
// auto-approve is off, so callers only report it when there's something to warn about. It travels
// as a notification rather than a line in the tab's terminal — a harness tab renders its PTY, so
// anything appended to its transcript is never seen.
export function autoApproveWithoutWorkspaceWarning(autoApprove: boolean): string | undefined {
  return autoApprove
    ? 'auto-approve is on without a workspace: prompts are approved unattended against your real files, with no sandbox confining the harness'
    : undefined;
}

// The two lines the approver reports. Exported so the remote translation can tell an approval from a
// stand-down by what was said, since both carry the screen capture that triggered them.
export const AUTO_APPROVED_MESSAGE = 'Auto-approved a permission prompt';
export const AUTO_APPROVE_STUCK_MESSAGE = 'Auto-approve could not clear the permission prompt; standing down';

// How many times in a row the approver answers the same gate screen. Captures are throttled, so a
// gate that clears and is immediately re-asked identically (a subagent re-running the same command)
// looks exactly like a gate the keystroke failed to clear; only an identical gate that outlasts this
// many approvals is treated as stuck.
const MAX_IDENTICAL_APPROVALS = 3;

// Watches a harness's screen captures and injects the approval keystroke when a permission gate is
// detected, then reports it. A loop guard stops re-injecting into an identical gate that outlasts
// MAX_IDENTICAL_APPROVALS approvals.
// Both reports pass the triggering capture, so a stand-down links the screen that defeated
// auto-approve the same way an approval links the screen it answered.
export class HarnessAutoApprover {
  private lastApprovedGateKey: string | undefined;
  private identicalApprovals = 0;
  private stuckNotified = false;
  private readonly gate: GateEntry | undefined;

  constructor(private opts: {
    harnessName: string;
    approve: (keystroke: string) => void;
    notify: (message: string, capture: ScreenCapture) => void;
  }) {
    this.gate = GATE_TABLE[opts.harnessName];
  }

  // Whether the approver has stood down on a gate it could not clear — the signal busy/ready
  // tracking uses to badge a gate that still needs the user despite auto-approve being on.
  get isStuck(): boolean { return this.stuckNotified; }

  onCapture(capture: ScreenCapture): boolean {
    if (!this.gate?.detect(capture.text)) {
      this.lastApprovedGateKey = undefined;
      this.identicalApprovals = 0;
      this.stuckNotified = false;
      return false;
    }
    const gateKey = gateRepeatKey(capture.text, this.gate);
    const repeat = gateKey === this.lastApprovedGateKey;
    if (repeat && this.identicalApprovals >= MAX_IDENTICAL_APPROVALS) {
      if (!this.stuckNotified) {
        this.stuckNotified = true;
        this.opts.notify(AUTO_APPROVE_STUCK_MESSAGE, capture);
      }
      return true;
    }
    this.opts.approve(this.gate.keystroke);
    this.lastApprovedGateKey = gateKey;
    this.identicalApprovals = repeat ? this.identicalApprovals + 1 : 1;
    this.stuckNotified = false;
    this.opts.notify(AUTO_APPROVED_MESSAGE, capture);
    return true;
  }
}
