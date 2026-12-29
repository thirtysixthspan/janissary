# Share ordered read-ahead across local and remote search
**Complexity: 4/10** — about 41 added lines, 5 requirements and 13 scenarios (p=5.24)

## Goal

Keep local search within the same eight-read limit as remote search and match each readable file in one worker request.

## Requirements

1. Both scans must “keep at most eight reads open” even when the first read is slow.
2. Deliver each readable path and its text “in order” despite out-of-order completion.
3. An abandoned generator must “stop scheduling reads” when the consumer stops at the match limit.
4. After cancellation, “reading stops” and a late result cannot publish rows.
5. Each readable file requires one matching request. “Drop the `matcher.detect` call before `matcher.rows`” for local search.

## Design decisions

- Put the bounded async generator in the existing search reader module. Keep a queue of pending reads and refill only as the consumer advances. Observe speculative failures immediately and surface the original error when its path is consumed.
- Keep the existing 64-path groups in the local scan to bound how far ahead it reads. No group should delay the first results.
- Reuse the policy reader and pass the same abort signal to the reader, generator and matcher. Check cancellation after each awaited read and match.
- Replace the obsolete detection comments in the scan, its tests and the shared matching helper. Keep the worker protocol intact ([assumption 1](#assumptions)).

## Preserved behavior

1. Local matches appear without waiting for a later file. “streams an early local match while later reads in its batch are pending” guards against buffering the full group.
2. The local scan stops at the first 250 matching rows. “stops at 250 rows, the first ones in path order, and settles as done once” guards against overflow or duplicate completion.
3. The remote scan returns one ordered array. “keeps path order and applies the result cap when reads finish out of order” guards against completion-order output.
4. Unreadable files stay excluded. “skips a secret path through the shared reader” guards against bypassing file policy.
5. A replaced search reports no error. “reports no failure for a scan the user cancelled” guards against showing a failure for cancellation.
6. Remote results appear together. “publishes remote rows only after the remote scan completes” guards against partial remote delivery.

## Assumptions

1. `src/search/matcher-worker-entry.ts:22` uses `matchFile` for a rows request. `src/search/search-files.ts:37` skips unmatched lines with `if (!span) continue`.
2. `src/plugins/search/scan.ts:16` sets `BATCH_SIZE` to 64. The existing cap test expects no read of the next group.

## Existing functionality

1. `src/search/search-files.ts:55` defines `CandidateReader` for one relative path. Reuse it to return text or skip a file.
2. `src/file-navigator/search-text.ts:43` calls `matcher.rows` directly. Use that approach locally.
3. `src/plugins/search/scan.ts:170` calls `matcher.dispose()` on completion or failure. Keep disposal in both scans.

## Implementation steps

1. Add `readCandidatesInOrder` to `src/search/search-files.ts` and use it in `searchText` and `scanBatch`. Stop consuming immediately at the cap. For a slow first path, only eight reads may start. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the reader and local scan tests and update the outdated comments. Clarify the scheduling and cancellation rules in `product/specs/search-tab.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `src/search/search-files.test.ts`, cover requirements 1–4 with a blocked first read, ordered results, skipped files, early exit, cancellation and a rejected reader.
- In `src/plugins/search/scan.test.ts`, exercise requirements 1, 4 and 5 by holding eight reads, cancelling before a ninth starts, cancelling during matching and checking worker calls for files with and without matches.
- Keep the existing cap, streaming and ordering tests in `src/plugins/search/scan.test.ts` and `src/file-navigator/search-text.test.ts` green.

## Out of scope

Worker protocol changes, file grep, search sorting and changes to remote transport.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Run `npx vitest run --project server src/plugins/search/scan.test.ts src/file-navigator/search-text.test.ts src/search/search-files.test.ts` and inspect the cancellation and cap cases. Expect eight pending reads with a blocked first path and exactly 250 ordered rows for a large search. A ninth read before a slot opens or a callback after cancellation indicates a regression.
