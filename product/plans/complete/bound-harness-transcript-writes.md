# Bound harness transcript writes and report file failures

**Complexity: 3/10** — About 29 added production lines across five files, with seven test scenarios (p=4.83).

## Goal

Use the shared bounded append writer for harness transcripts so disk failures surface without interrupting live monitors.

## Requirements

1. “A failed transcript file is reported” once when it cannot be opened or written.
2. The same report appears when pending transcript bytes would exceed the shared bound. That transcript stops writing for the rest of the tab's life.
3. Monitors continue receiving entries after a file failure.

## Design decisions

- Give the tailer a lazily opened BoundedAppendFile and wire its failure callback in harnessRuntime.
- Report `harness transcript failed` as an explicit event with the same defaults as the shell transcript warning.
- Keep the established transcript path available when the file contains earlier output.

## Preserved behavior

1. Opening is lazy and uses a single append stream, covered by “accumulates entries and appends them to one lazily opened stream”.
2. With logging off, monitor entries continue and no file opens, covered by “keeps entries in memory without a file when persist is false”.
3. Source failures stop polling and keep the last blocks, covered by “reports a fatal read once, stops polling, and retains the blocks it received”.
4. Closing the tailer stops polling and ends the stream, covered by “stops polling and closes the stream on dispose”.

## Assumptions

1. `src/harness/observers.ts:70` creates the local or remote `HarnessTranscriptTailer` using the same logging setting.
2. `src/bounded-append-file.ts:3` defines `MAX_PENDING_APPEND_BYTES` as 4 MiB.

## Existing functionality

1. `src/bounded-append-file.ts:79` implements `abandon` and latches the callback.
2. `src/notifications/index.ts:108` classifies `shell-transcript-failed` as explicit.

## Implementation steps

1. Replace the raw stream with BoundedAppendFile in the tailer and register the callback through observers and the notification event, format, and alert defaults. Adapt the tailer stream fixture to the shared writer. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the file-failure and notification cases. Update the harness transcript and notifications specs and the existing harness help and user guides. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Show `harness transcript failed` through the existing notifications feed and its usual desktop error alert. The line is attributed to the harness tab and appears once.

## Tests

- `src/harness/transcript/tailer.test.ts` exercises a resolver error, a stream write error, and a batch over the pending limit. Later entries must reach monitors and the writer must stay abandoned.
- `src/harness/observers.test.ts` pins the write-failure notification and its distinction from the read-failure callback.
- `src/notifications/format.test.ts` and `src/notifications/index.test.ts` cover the text and focus policy.

## Out of scope

Source polling, asciicast recording, and transcript file retention.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project, place a regular file at the transcript directory path before the first harness entry arrives. Check for one `harness transcript failed` notice, no saved transcript, and new transcript entries in the monitor.
