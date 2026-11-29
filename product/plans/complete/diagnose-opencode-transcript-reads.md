# Report fatal OpenCode transcript read failures
**Complexity: 6/10** — About 100 added lines across 12 existing production files and nine regression scenarios (p=5.95).

## Goal

Tell a user when OpenCode transcript collection has stopped because its database could not be read. Keep the normal wait for a new session and the separate screen snapshot feed.

## Requirements

1. Keep “opening a database that does not exist yet” quiet until the transcript resolution deadline.
2. Retry “`busy` or `locked` query errors” without advancing past a batch that did not complete.
3. “Report the first real query failure immediately with the harness label and the error text” on the existing notification event.
4. “Stop polling only for a fatal error” or when the existing resolution deadline expires.
5. “Keep the current behavior of never throwing into a tab and of falling back to screen snapshots.”
6. Preserve the same failure behavior when “the source” runs on a remote harness.

## Design decisions

- Keep existing transcript blocks as the success value. Add a structured terminal failure to the source result. Only the OpenCode reader produces this result locally.
- Classify SQLite primary result codes for BUSY and LOCKED. Before opening, check whether the database exists. An empty SQLite schema is allowed time to initialize.
- Commit the cursor only after every row in a batch has rendered. Report the source as resolved only after a successful message read for the matched session.
- Carry a failure over an optional field of the existing remote transcript frame. Record it for reattachment beside the retained transcript. Older peers can still receive or send ordinary transcript blocks.
- Keep the existing notification event and its one-shot callback. The feed's provenance header identifies the harness tab and the failure body identifies the reader and the error.

## Preserved behavior

1. A missing database emits no blocks and stays unresolved before a file exists. Covered by “reports nothing and stays unresolved when the database does not exist” in `src/harness/transcript/opencode.test.ts`.
2. A newly created OpenCode database can still resolve, and children with tied timestamps do not replay. Covered by “discovers a late database and child without replaying tied rows in the flat schema” in `src/harness/transcript/opencode.test.ts`.
3. An unresolved source reports once at the ordinary deadline and stops. Covered by “notifies exactly once at the resolve deadline and stops polling” in `src/harness/transcript/tailer.test.ts`.
4. A transcript remains watchable with file persistence disabled. Covered by “keeps entries in memory without a file when persist is false” in `src/harness/transcript/tailer.test.ts`.

## Assumptions

1. Both OpenCode layouts share one owner for opening, selecting a session, and polling. `src/harness/transcript/opencode.ts:22` creates one `OpencodePoller`.
2. Screen observation is independent of transcript collection. `src/harness/observers.ts:59` creates `HarnessScreenReader` separately.

## Existing functionality

1. `src/harness/transcript/opencode-poll.ts:28` is the common `poll` entry point.
2. `src/harness/transcript/tailer.ts:96` owns the one-shot `giveUp` notification.
3. `src/harness/observers.ts:70` passes the tab label to `notify`.
4. `src/remote/replay-history.ts:78` replays transcript blocks to a rebuilt tab.

## Implementation steps

1. Add the failure branch and optional resource cleanup in `src/harness/transcript/source.ts`. Update the consolidated OpenCode source and poller for quiet, retryable, and fatal outcomes. Dispose the open read connection when its owner stops polling. Update the tailer and observers to pass through the one-shot diagnostic. Format it in `src/notifications/format.ts`. Extend the existing remote transcript frame, decoder, history, peer poller, and local drain to carry the same failure without changing the frame type or version. Run `$janissary/scripts/run.mjs check-diff`.
2. Add regression tests for empty initialization, SQLite BUSY and LOCKED, broken schema, the one-shot callback, and the remote frame and restore paths. Run `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/harness-recording.md`, `product/specs/notifications.md`, and the matching existing harness and notifications help text under `documentation/user-documentation/`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A fatal OpenCode transcript failure appears once in the notifications feed under the affected tab. The panel shows `could not read OpenCode session transcript: <reason>`.

## Tests

1. In `src/harness/transcript/opencode.test.ts`, let an empty database become usable, release a real exclusive SQLite lock, inject an extended LOCKED error during a later part read, and read a v2 fixture with a missing message column. Update the existing unrecognized schema test to expect the new terminal result and continue checking that polling does not throw (requirements 1–4).
2. In `src/harness/transcript/tailer.test.ts`, keep the blocks already read, stop after one report, and leave the pre-existing missing-transcript message and deadline behavior covered (requirements 3–5).
3. In `src/notifications/format.test.ts`, verify the exact body with a diagnostic reason (requirement 3).
4. In the remote follower, adapter, protocol, and replay history suites, verify the peer stops on a fatal outcome, both saved blocks and reason survive reconnect, and the optional field survives encoding and decoding (requirement 6).

## Out of scope

Changes to monitor screen capture, JSONL reader error handling, and transcript storage layout.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Use a scratch OpenCode v2 database whose session row matches the harness and whose message table lacks `data`. Open the harness tab and inspect its notification feed. Expect one `could not read OpenCode session transcript: no such column: data` notification on the first poll. Let a second poll interval pass and confirm the report stays singular and the tab continues to show screen output.
