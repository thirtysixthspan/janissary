# Keep auto-approving when several subagents ask for permission at once

**Complexity: 2/10** — 1 production file, 4 requirements, 3 test scenarios (p=3.94).

## Goal

Auto-approve quits early when several subagents ask for permission at the same time. The issue reports that "each approval works, but another approval awaits right behind it and the backoff mechanism quits to early". Each prompt in such a queue should be answered on its own merits, so that only a prompt the keystroke really cannot clear makes auto-approve stand down.

The cause is the key the loop guard uses to recognize a repeat. `gateRepeatKey` keeps only a gate's question, numbered options, and footer. Claude and codex print the same text there for every shell command, so prompts for different commands produce the same key. When one prompt replaces another with no gate-free capture in between, the guard counts them as one prompt that will not clear and stands down after the third approval.

## Requirements

1. Claude prompts that arrive back to back and differ only in what they ask to run are each approved, however many there are ("the logic needs updating to deal with many different permission prompts coming in at the same time").
2. Codex prompts that arrive back to back and differ only in what they ask to run are each approved.
3. A run of different prompts records an approval for each one and never records a stand-down.
4. When auto-approve has stood down on one prompt and a prompt for a different request replaces it, the new prompt gets its own three approvals.

## Design decisions

- The loop guard compares prompts by `permissionPromptIdentity`, the identity busy tracking already uses to tell one unanswered prompt from the next (see [Assumptions](#assumptions) 1). Both consumers then agree on what counts as the same prompt.
- The guard's own `gateRepeatKey`, `isNumberedOptionLine`, and per-harness `isGateLine` predicates are deleted, because the shared identity replaces them.
- The limit of three approvals for one unchanged prompt stays. It is a settled choice from an earlier fix, and the fault is in what counts as unchanged.
- A detected gate with an empty identity counts as a repeat of another gate with an empty identity. An unidentifiable prompt therefore still stands down instead of receiving keystrokes forever.

## Preserved behavior

1. A gate that outlasts three approvals still stops receiving keystrokes and records one stand-down. It must never go back to receiving Enter without limit. Pinned by `suppresses re-injection once the identical gate outlasts three approvals, notifying once`.
2. A task panel redrawing below a stuck claude gate does not restart the count. Pinned by `stands down on the same gate even when cosmetic chrome redraws around it`.
3. A spinner redrawing above a stuck codex overlay does not restart the count. Pinned by `stands down on the same codex overlay when a spinner redraws around it`.
4. A prompt re-asked at once with the same command is approved again. Pinned by `approves the repeated subagent gate again instead of standing down`.
5. A screen with no gate restores the full three approvals. Pinned by `restores the full approval budget once the screen leaves the gate`.
6. A remote harness stands down on a stuck gate from the far side. Pinned by `stands down on a gate that does not clear, without re-sending the keystroke, carrying its capture`.

## Assumptions

1. The shared identity includes the request text. `src/harness/claude-permission-gate.ts:39` `claudePermissionPromptIdentity` returns the lines from below the prompt's header through its `No` option, and `src/harness/codex-permission-gate.ts:94` `codexPermissionPromptIdentity` returns the lines from the title down to the footer.
2. The shared identity leaves out what redraws around the prompt. It starts below the header or separator rule and ends at the last option, so task panels, spinners, and footers fall outside it.
3. Local and remote tabs run the same approver: `src/harness/auto-approve-wire.ts:16` and `src/remote/serve-processes-detect.ts:60` both construct `new HarnessAutoApprover`.

## Existing functionality

1. `src/harness/permission-prompt-identity.ts:5` `permissionPromptIdentity(text, harnessName)` selects the identity function for each harness. Reused as is.
2. `src/harness/auto-approve.ts:112` `HarnessAutoApprover` holds the approval counter and the one-time stand-down. Only its comparison key changes.

## Implementation steps

1. Add `src/harness/auto-approve-queue.test.ts` with the cases under [Tests](#tests), and confirm they fail against the current guard.
2. In `src/harness/auto-approve.ts`, have `HarnessAutoApprover.onCapture` take its key from `permissionPromptIdentity`. Delete `gateRepeatKey`, `isNumberedOptionLine`, and the `isGateLine` member of `GateEntry` with its three table entries. Update the comment on `MAX_IDENTICAL_APPROVALS` where it describes the comparison. Run `$janissary/scripts/run.mjs check-diff`.
3. Update the stand-down paragraph in `product/specs/harness.md` and the matching paragraph in `documentation/user-documentation/advanced-agents/harness.md` to say that prompts for different requests count separately. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/auto-approve-queue.test.ts`:

- Five claude prompts that differ only in the command are all approved with no stand-down (requirements 1 and 3).
- Five codex prompts that differ only in the command are all approved with no stand-down (requirements 2 and 3).
- After a stand-down on one prompt, a prompt for another command gets three approvals, and a fourth capture of it stands down (requirement 4).

## Out of scope

- Changing the three-approval limit or the throttling of screen captures.
- Telling apart prompts whose requests are word for word the same. More than three of those in a row, with no other screen between them, still look like one prompt that will not clear.
- Changing how prompts are detected, the approval keystroke, or the notification text.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then launch a claude harness tab, ask it to start five subagents that each run a different shell command needing permission, and watch the notifications feed. Each prompt should record `Auto-approved a permission prompt`. A `standing down` line while prompts are still changing means the fix is incomplete.
