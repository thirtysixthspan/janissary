# Badge a replacement permission prompt after delegated delivery
**Complexity: 3/10** — About 65 added lines across four existing source files, with seven test scenarios (p=4.77).

## Goal

Alert the user when a different permission request appears in a hidden caller after a delegated write and the user has already cleared the earlier prompt's badge.

## Requirements

1. “Raise a fresh badge when a different unanswered permission prompt replaces an already-read prompt after a delegated write.” Recognize changes in visible request details even when the choices match. Raise the badge on the first capture and notify after 30 seconds if it remains unread.
2. “Check … continuing prompts with unrelated redraws.” Preserve the read state or original unread deadline when the same prompt persists across delivery and unrelated surrounding output changes.

## Design decisions

- Compare visible prompt text within the active menu or panel, using each harness's existing permission anchors to isolate the request. Include request details and choice labels while omitting outside output and shortcut hints.
- Replace the previous unanswered-gate flag with the identity of the last unanswered prompt. Use a changed identity only when deciding whether to reconcile the local unread baseline after delivery.

## Preserved behavior

1. Ordinary idle requires two fresh ready captures after delivery. A single capture must never raise the ordinary idle badge. The test “restarts the fresh debounce if a busy capture follows the first ready capture after delivery” pins this behavior.
2. An intervening capture without an unanswered gate lets the returning gate badge. The test “reports a returning gate after one intervening post-delivery ready capture” pins this behavior.
3. The approver stands down after repeated approvals of an identical prompt. The test “stands down once the identical gate outlasts three approvals” pins this behavior.
4. The remote harness reports busy and ready through its existing transition frames. The test “emits a live busy-transition frame while attached, sourced from the shared BusyTracker” pins this behavior.

## Assumptions

1. `src/harness/busy-status.ts:95` uses `hasUnread === false` to recognize a badge cleared after delivery. Remote captures supply no local badge state.
2. `src/harness/busy-status.ts:146` arms the escalation only when `markUnread(label)` succeeds.
3. `src/harness/auto-approve.ts:80` already compares prompt lines for approval retries. Badge tracking also needs the request body and uses a separate comparison.

## Existing functionality

1. `src/harness/busy-status.ts:89` uses `recheck` to reset the readiness baseline when a delegated write enters the terminal.
2. `src/harness/claude-permission-gate.ts:14`, `src/harness/codex-permission-gate.ts:48`, and `src/harness/opencode-permission-gate.ts:22` identify each harness's live menu or panel.

## Implementation steps

Add badge-only identity readers beside the Claude, Codex, and OpenCode gate detectors and dispatch to them from a permission-prompt module. Compare successive unanswered identities in `BusyTracker.observe`. Keep existing capture classification, approval, and transition wiring. Check with `$janissary/scripts/run.mjs check-diff`.

Exercise the local handler and update `product/specs/harness.md` to distinguish a continuing request from a visibly different one. Check with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Use the existing unread badge on the hidden caller's tab and the existing waiting notification. When a new request replaces a read prompt, show the badge as soon as that request is captured. If the badge is still present 30 seconds later, show the waiting notification.

## Tests

- In `src/harness/busy-status.test.ts`, deliver a child question while the caller is at a read permission prompt. Capture a different request with the same menu for Claude, Codex, and OpenCode. Check that the badge and escalation start immediately and that a repeated capture keeps the deadline.
- Exercise continuing read and unread prompts with unrelated redraws. Check that a read prompt stays quiet and an unread prompt keeps the original escalation.
- Run the existing debounce, intervening-ready, approval, and remote transition tests.

## Out of scope

Approval actions and retry behavior, remote wiring, and distinguishing requests that render identically in consecutive captures.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch app, open a harness tab at a permission prompt, switch to another tab after reading it, and send a delegated question. Have the next captured prompt show a different command with the same choices. The hidden tab should badge on that capture and notify after 30 seconds if unread. On a continuing prompt with only surrounding text redrawn, the cleared badge should stay clear. Once ordinary input resumes after a delivery, a lone ready capture should stay quiet until the next ready capture.
