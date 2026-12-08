# Deliver delegated harness prompts without waiting for an empty input box

**Complexity: 5/10** — About 40 added lines across nine production files and nine test scenarios (p=5.39).

## Goal

Deliver MCP-delegated tasks and subsequent prompts when their terminal can accept input. The backlog entry asks to remove the wait for a harness to be “free from user input” because recognizing an empty input box from a terminal capture is fragile.

## Requirements

1. Deliver the initial task to a ready local or remote child whose terminal has text in its input box or has no usable capture. This follows “don't wait for the harness to be free of text before sending a command.”
2. Deliver follow-ups, caller events, and caller-routed questions under the same rule. This follows “remove any code tasked with waiting for the harness to be free from user input.”
3. Allow the next queued prompt after the preceding paste and Enter finish at the PTY. Preserve distinct submissions even when the screen never shows an empty input box.
4. Schedule Claude's delegated-run fallback once when a non-native usage-limit stop gives a trusted reset, regardless of the input box. The user clarified “we assume for this feature that there is no external user input.”

## Design decisions

- Complete an automated write when the existing paste-and-Enter operation finishes or is dropped. Both host paths use the same writer and preserve its PTY generation checks.
- Remove all input-box checks from delegation, including the one that determines whether to schedule Claude's usage-limit fallback, based on assumption 1.

## Preserved behavior

1. Prompts wait for their live terminal to become ready and remain ordered. `queues follow-ups sent during provisioning behind the first prompt and delivers them in order` guards against a follow-up overtaking the task or a write during busy work.
2. A human question panel blocks the child's task. `blocks the first delegated prompt while a question is pending on the child tab` guards against typing before the answer.
3. A caller question and an event submit separately. `never shares a write between a caller question and an event` guards against interleaving writes from different queues.
4. OpenCode applies and reads back the requested model before typing the task. `applies and measures the OpenCode child model before its first prompt` guards against starting work with a different model.
5. A failed write releases its turn. `drops a failed write and keeps draining the prompt queue` guards against losing later prompts when a paste or submit fails.
6. Usage-limit pauses block child prompts. `stays blocked on a usage-limit pause whose screen looks idle until the resume clears` guards against submitting while the child is paused.

## Assumptions

1. The user confirmed delegated runs assume no external user input. `src/harness/delegation/continuation.ts:98` uses `composerEmpty` to decide whether to schedule Claude's fallback. Remove that draft-text check under the same assumption.

## Existing functionality

1. `src/harness/input.ts:27` defines `typeIntoHarness`, the shared paste-and-Enter writer for delegation, `send`, and schedules.
2. `src/harness/delegation/local-delivery.ts:14` defines `deliveryTerminal` and `src/remote/serve-delegation-terminal.ts:14` defines `remoteTerminal`. These adapters supply live, busy, and pending-question facts to the same delivery queue.
3. `src/harness/delegation/continuation.ts:84` uses `resumeInstant` to derive a trusted reset. Keep that check and let Claude's native wait take precedence.

## Implementation steps

1. Update `typeIntoHarness` in `src/harness/input.ts` to signal when a write ends. Have `Delivery` and `CallerWriteQueue` release their turns through that callback. Remove capture timestamps and input-box checks from delivery, including its local and remote adapters. Delete the OpenCode input-box parser and remove the input-box check in Claude's usage-limit continuation. A first task can be pasted into a ready OpenCode child even if its input box shows draft text. Run `$janissary/scripts/run.mjs check-diff`.
2. Replace capture-dependent delivery assertions with PTY write assertions, then update the delegation sections of `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The existing harness tab receives the delegated task in its input box as soon as the harness is live and ready. Busy, question, and usage-limit states hold queued prompts. The caller's harness tab receives events and caller-routed questions through the same paste-and-Enter interaction.

## Tests

- In `src/harness/delegation/delivery.test.ts`, exercise local launch with draft text. Assert that child prompts, caller events, and caller-routed questions continue after Enter without new captures. Verify that Claude's fallback is scheduled with draft text and a trusted reset. Retain the busy, question, usage-limit, failure, and PTY replacement cases.
- In `src/harness/input.test.ts`, verify that write completion follows Enter and lease release, and still arrives after a queued paste or a delayed Enter fails.
- In `src/remote/serve-mcp.test.ts`, launch and send a follow-up through the far-side MCP entry point with an unchanged capture containing draft text. Check the PTY's paste-and-Enter order and keep the remote question and model selection cases passing.

## Out of scope

Harness tab labels, authentication, workspace trust, and OpenCode model selection.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch Janissary session, launch a delegated harness whose input box displays draft text. Send a follow-up through MCP and verify the PTY receives the task, Enter, the follow-up, and Enter in that order. The prior behavior leaves the task queued while the text remains visible.
