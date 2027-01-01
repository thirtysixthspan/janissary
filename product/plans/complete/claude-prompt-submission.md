# Submit automated Claude prompts as a single paste
**Complexity: 2/10** — 4 added lines in 1 production file and 10 test scenarios (p=3.88)

## Goal

A Claude child should start on its first command without a person pressing Return. In a scratch Claude Code 2.1.356 session, a 102,655-byte task arrived as many pastes and stayed in the composer after Enter. The same task with bracketed paste reached the working state after one Enter.

## Requirements

1. For “when claude creates a janissary harness, the first command is not accepted”, deliver the child's complete task, context and run note as one bracketed paste, even across terminal read boundaries.
2. For “just aways in the command bar. It runs if the user hits return”, submit the paste with one separate Enter. Apply the same delivery to a Claude launch with an initial prompt and to subsequent automated prompts.

## Design decisions

- Extend the existing harness name set to include Claude. Claude enables bracketed paste and accepts a framed slash command. The framing keeps the whole task together even when the terminal reads it in chunks.
- Keep the existing delay and write lease. A second Enter could answer a menu that opened after the first submission.

## Preserved behavior

1. Codex still receives one framed paste and a separate Enter. A raw burst could insert a newline. See “frames a codex harness prompt as a bracketed paste, then submits with a delayed Enter”.
2. OpenCode and SSH receive plain text so escape sequences cannot reach an arbitrary remote program. See “writes the text plain for every other harness view target”.
3. A replacement terminal must never receive an old submit. See “raises no prompt-submitted for either write when invalidation drops the generation before the timer”.
4. Human input waits until the automated submit finishes. See “holds human input typed during a paste and replays it in order after the Enter”.
5. A failed paste must release the write slot. See “releases the boundary when the paste write throws”.
6. Follow-ups must wait behind the first task. See “submits each queued prompt in order without a terminal capture”.

## Assumptions

1. The report names the caller. The destination determines how to send the text. The child writer uses `terminal.harnessName` in src/harness/delegation/delivery.ts:173.
2. The initial launch clause uses the scheduler. See `oneShotRunEntry` in src/harness/manager.ts:193.

## Existing functionality

1. Reuse `PASTE_FRAME_NAMES` in src/harness/input.ts:15 and the payload construction at line 36.
2. Reuse `typeIntoHarness` in src/schedule/manager.ts:265 and src/commands/send.ts:24.
3. Reuse the shared writer for caller events in src/harness/delegation/caller-writes.ts:84 and keep-alive in src/harness/keep/alive/index.ts:153.

## Implementation steps

1. Add Claude to the framed targets in src/harness/input.ts and update the comment explaining why. A long task should appear as one paste. Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.
2. Update the affected PTY expectations and failure inputs in the tests below. Check a long first prompt and a one-shot launch. Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.
3. Update product/specs/harness.md, product/specs/send.md and product/specs/scheduling.md to describe automatic submission and paste framing. Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.

## UI design

1. In the existing Claude terminal the first prompt appears as a single paste, then work begins. The terminal keeps its current focus, key bindings, busy indicator and failure handling. Long text can appear as a collapsed paste while Claude processes it.

## Tests

1. For requirement 1, exercise a long multiline first task in src/harness/delegation/delivery.test.ts. Check the complete framed text and exactly one Enter. Cover follow-up order, failed writes and held typing.
2. For requirement 2, check a short prompt and separate Enter in src/harness/input.test.ts and the one-shot delivery in src/schedule/manager.test.ts. Exercise the launch and slash command in src/controller.test.ts and the send command in src/commands/send.test.ts.
3. Check the same framing for caller events and keep-alive in src/harness/delegation/run/outstanding.test.ts, src/harness/keep/alive/index.test.ts and src/remote/serve/processes/index.test.ts. Check rejection, invalidation and plain input for other targets.
4. Update the PTY expectations exposed by the first diff check in src/mcp/executor.test.ts, src/remote/serve/mcp.test.ts and src/harness/delegation/run/run.test.ts. Check caller questions, remote follow-ups and delivery order after a role switches to Claude.

## Out of scope

Startup detection, manual typing, permission prompts and retry policies.

## Verification

Run `$janissary/scripts/run.mjs check-diff` through the package command. In a scratch instance run `harness claude --no-workspace --no-browser --no-auto-approve with /help`. The help panel should open without another Return. A draft left in the composer indicates failure. Repeat with a long multiline task against an isolated Claude process and check for one paste followed by the working indicator.

The scratch instance opened the help panel on the first submission with `--no-mcp` also set. Claude Code 2.1.356 recorded the complete 102,655-byte task in one paste and showed its working indicator when the built writer sent it. The isolated process used a local endpoint to check submission without a model reply.
