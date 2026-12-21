# Document conditional remote unread reports
**Complexity: 1/10** — Zero production code changes or new test scenarios (p=1.578).

## Goal

Bring the remote server spec and wire comments in line with the existing live unread report so maintainers can distinguish a fresh badge request from an ordinary duplicate.

## Requirements

1. Describe the “optional `unreadIfClear: true` field on live reports” and why a post-delivery report can repeat the far-side busy and unread decision.
2. Describe the “near-side badge check and timer preservation,” including when a fresh badge starts escalation.
3. Describe the “`unread` fallback for an older reader,” including both values on a conditional report.
4. Explain “how the attach snapshot resets the report baseline,” including which fields the snapshot carries.
5. Explain “how detached live reports are discarded.”

## Design decisions

- Keep the complete contract in the remote server spec and summarize the same rules beside the wire frame and in the protocol history.
- Distinguish the far-side report baseline from the near-side tab's badge, which is checked when a report is applied.

## Preserved behavior

1. An eligible post-delivery idle report can reach the near side even when the last decision was identical. The `reports one fresh idle decision after delivery (snapshot during debounce: %s)` test guards against deduplicating it.
2. A conditional idle report leaves an existing badge and its escalation deadline in place. The `applies an idle report with read=$read, unread=$unread and unreadIfClear=$unreadIfClear` cases guard against restarting that timer.
3. An attach snapshot updates the duplicate-report baseline. The `uses the attach snapshot as the next idle report baseline` case guards against comparing later reports to pre-attach state.
4. Detached live reports are discarded. The `drops a busy-transition frame emitted while detached rather than queuing it` case guards against replaying an old badge request on attach.

## Assumptions

1. `src/harness/busy-status.ts:122` compares the new decision to the previous `busy` and `unread` values. Conditional reports send `unread: !unchanged`.
2. `src/remote/pty-session.ts:96` uses `hasUnread` at application time when the optional field is true.

## Existing functionality

1. `src/remote/frame/decode-detect.ts:87` defines `decodeBusyTransition`, which accepts the optional field and retains the required boolean `unread` field.
2. `src/harness/busy-status.ts:45` defines `snapshot()`, which records the same state it returns for attach as the new report baseline.
3. `src/remote/serve-detach-capture.ts:31` defines `busyTransitionFrames`, which sends each snapshot with its plain `busy` and `unread` values.

## Implementation steps

1. Update the comments on `busy-transition` in `src/remote/protocol.ts` and `src/remote/protocol-frames.ts`. Run `$janissary/scripts/run.mjs check-diff`.
2. Replace the change-only rule in `product/specs/remote-server.md` with the live report, mixed-version, and attach contracts. Run `$janissary/scripts/run.mjs check-diff`.
3. Promote the plan to complete and remove the first entry from `product/backlog/pull-request.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only change. Verify the wording by reading it against the tracker, frame decoder, near-side handler, and the cases in `src/remote/serve-processes.test.ts`, `src/remote/pty-session.test.ts`, and `src/remote/serve.test.ts`.

## Out of scope

Runtime behavior, protocol version changes, and the separate attach regression-test backlog entry.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Compare the spec and comments with the existing encoder, decoder, and badge application. A complete description covers both legacy unread values, preserves the timer for an already-unread tab, and explains how the plain attach snapshot resets the baseline while detached reports are discarded. Compare the remaining backlog entry with its original text.
